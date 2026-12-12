import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Type, Image as ImageIcon, QrCode, Shield, Plus, Trash2, Copy, Move, 
  ArrowUp, ArrowDown, Save, Printer, Download, Eye, RotateCcw, 
  Check, X, Sparkles, ChevronDown, CheckSquare, Square, ZoomIn, 
  ZoomOut, Upload, ShieldCheck, Flame, Clock, Award, Tag, RefreshCw,
  AlignLeft, AlignCenter, AlignRight, Bold, Palette, Minus, Circle,
  LayoutGrid, Maximize2, Calendar, UtensilsCrossed, ArrowRight, Layers,
  EyeOff, Lock, Unlock, Thermometer, AlertTriangle
} from 'lucide-react';
import { Truck, MenuItem } from '../../types';
import { CanvasElement, labelTemplateService, LabelTemplateDoc } from '../../services/labelTemplateService';
import { CURATED_GOOGLE_FONTS, GoogleFontOption, googleFontManager } from '../../utils/googleFontLoader';
import { labelSheetPrinter, DesignerLabelData, PdfGenerationOptions } from '../../services/labelSheetPrinter';
import { qrCodeService } from '../../services/qrCodeService';
import { getProtectedQrUrlError, sanitizePublicQrUrl } from '../../utils/qrUrlGuard';
import { menuItemService } from '../../services/menuItemService';
import { kitchenLabelService } from '../../services/kitchenLabelService';
import { AwesomeDatePopup } from './AwesomeDatePopup';
import { toPng } from 'html-to-image';

// Commercial Kitchen Temperature Presets for Hot and Cold Hold
export const STORAGE_TEMP_PRESETS = [
  {
    group: '❄️ Cold Hold Presets (≤ 41°F)',
    options: [
      { label: '38°F (Walk-in Cooler / Cold Hold)', value: '38°F (Walk-in Cooler)' },
      { label: '40°F (Refrigerated Prep Table)', value: '40°F (Refrigerated)' },
      { label: '41°F (FDA Max Cold Hold Limit)', value: '41°F (Max Cold Hold)' },
      { label: '34°F - 36°F (Dairy / Meat Storage)', value: '36°F (Dairy/Meat)' },
      { label: '0°F (Commercial Deep Freezer)', value: '0°F (Deep Freeze)' },
      { label: '-10°F (Ice Cream / Ultra Cold)', value: '-10°F (Ice Cream)' },
    ]
  },
  {
    group: '🔥 Hot Hold Presets (≥ 135°F)',
    options: [
      { label: '135°F (FDA Min Hot Hold Limit)', value: '135°F (Hot Hold)' },
      { label: '140°F (Steam Table / Buffet)', value: '140°F (Steam Table)' },
      { label: '150°F (Hot Holding Cabinet)', value: '150°F (Hot Cabinet)' },
      { label: '165°F (Cook & Reheat Threshold)', value: '165°F (Cook & Reheat)' },
      { label: '180°F (Soup / Chili Warmer)', value: '180°F (Hot Soup)' },
    ]
  },
  {
    group: '📦 Dry & Ambient Storage',
    options: [
      { label: '68°F (Dry Goods / Pantry)', value: '68°F (Dry Storage)' },
      { label: 'Room Temp (Ambient Display)', value: 'Ambient (Room Temp)' },
    ]
  }
];

interface CustomLabelDesignerProps {
  truck: Truck;
  ownerId: string;
  initialTemplate?: LabelTemplateDoc | null;
  onSaved?: (doc: LabelTemplateDoc) => void;
  onBackToGallery?: () => void;
}

// Preset food safety badge definitions
const SAFETY_BADGES = [
  { id: 'gf', text: 'GF', label: 'Gluten-Free', color: '#047857', bg: '#ecfdf5' },
  { id: 'df', text: 'DF', label: 'Dairy-Free', color: '#0284c7', bg: '#f0f9ff' },
  { id: 'nf', text: 'NF', label: 'Nut-Free', color: '#7e22ce', bg: '#faf5ff' },
  { id: 'vegan', text: 'VEGAN', label: 'Vegan', color: '#15803d', bg: '#f0fdf4' },
  { id: 'halal', text: 'HALAL', label: 'Halal Certified', color: '#b45309', bg: '#fffbeb' },
  { id: 'cold_temp', text: '❄ < 41°F', label: 'Keep Cold (< 41°F)', color: '#0369a1', bg: '#e0f2fe' },
  { id: 'hot_temp', text: '🔥 > 135°F', label: 'Keep Hot (> 135°F)', color: '#c2410c', bg: '#fff7ed' },
  { id: 'sealed', text: '✓ SEALED', label: 'Tamper Evident Seal', color: '#047857', bg: '#d1fae5' },
  { id: 'fresh', text: '👨‍🍳 FRESH PREP', label: 'Fresh Kitchen Prep', color: '#0f172a', bg: '#f1f5f9' },
  { id: 'verified', text: '🛡 VERIFIED', label: 'Health Compliant', color: '#047857', bg: '#ecfdf5' },
];

// Curated HEX Color Palette
const COLOR_PALETTE = [
  '#0f172a', // Slate 900
  '#1e293b', // Slate 800
  '#dc2626', // Red 600
  '#b91c1c', // Red 700
  '#d97706', // Amber 600
  '#b45309', // Amber 700
  '#059669', // Emerald 600
  '#047857', // Emerald 700
  '#0284c7', // Sky 600
  '#4338ca', // Indigo 700
  '#7e22ce', // Purple 700
  '#ffffff', // White
];

// Highlight background options
const BG_PALETTE = [
  { label: 'None', val: 'transparent' },
  { label: 'White', val: '#ffffff' },
  { label: 'Light Red', val: '#fef2f2' },
  { label: 'Light Green', val: '#ecfdf5' },
  { label: 'Light Amber', val: '#fffbeb' },
  { label: 'Light Blue', val: '#f0f9ff' },
  { label: 'Slate Dark', val: '#0f172a' },
];

// Quick commercial kitchen food prep presets for dropdown
const QUICK_PREP_PRESETS = [
  'Sliced Organic Tomatoes',
  'Marinated Carne Asada',
  'Shredded Monterey Jack',
  'House Salsa Verde',
  'Grilled Seasoned Chicken',
  'Fresh Guacamole',
  'Diced Spanish Onions',
  'House Brewed Iced Tea',
  'Artisan Burrito',
  'Crispy Churros'
];

export interface DesignerTemplatePreset {
  id: string;
  name: string;
  category: 'prep' | 'retail' | 'safety' | 'catering' | 'cup' | 'promo';
  description: string;
  foodName: string;
  elements: (truckName: string, truckLogo: string, qrUrl: string) => CanvasElement[];
}

export const DEFAULT_DESIGNER_TEMPLATES: DesignerTemplatePreset[] = [
  {
    id: 'boh_prep',
    name: 'BOH Food Prep & Bold EXP',
    category: 'prep',
    description: 'Commercial kitchen prep tag with oversized EXP date banner and allergen badges',
    foodName: 'Sliced Organic Tomatoes',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_brand_header',
        type: 'text',
        x: 18,
        y: 12,
        width: 310,
        height: 22,
        text: (truckName || 'FOOD TRUCK').toUpperCase(),
        fontSize: 12,
        fontSizePt: 12,
        maxChars: 24,
        fontWeight: 'bold',
        fontFamily: 'Inter',
        color: '#0f172a',
        zIndex: 1
      },
      {
        id: 'el_exp_banner',
        type: 'date_banner',
        x: 335,
        y: 10,
        width: 175,
        height: 28,
        text: 'EXP: {{exp_date}}',
        fontSize: 14,
        fontSizePt: 14,
        maxChars: 18,
        fontWeight: 'black',
        fontFamily: 'Courier Prime',
        color: '#dc2626',
        backgroundColor: '#fef2f2',
        borderRadius: 6,
        borderColor: '#fca5a5',
        borderWidth: 1,
        zIndex: 2
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 18,
        y: 42,
        width: 380,
        height: 36,
        text: '{{food_name}}',
        fontSize: 18,
        fontSizePt: 18,
        maxChars: 22,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#020617',
        zIndex: 3
      },
      {
        id: 'el_prep_info',
        type: 'text',
        x: 18,
        y: 82,
        width: 380,
        height: 22,
        text: 'Prep: {{prep_date}} | Staff: {{initials}}',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 32,
        fontWeight: 'normal',
        fontFamily: 'Inter',
        color: '#475569',
        zIndex: 4
      },
      {
        id: 'el_divider_1',
        type: 'shape',
        shapeType: 'divider',
        x: 18,
        y: 110,
        width: 490,
        height: 2,
        borderColor: '#e2e8f0',
        borderWidth: 1,
        zIndex: 5
      },
      {
        id: 'el_temp_info',
        type: 'text',
        x: 18,
        y: 125,
        width: 250,
        height: 24,
        text: 'Keep Temp: {{temp}}',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 24,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#334155',
        zIndex: 6
      },
      {
        id: 'el_badge_gf',
        type: 'badge',
        x: 290,
        y: 122,
        width: 60,
        height: 26,
        text: 'GF',
        color: '#047857',
        backgroundColor: '#ecfdf5',
        borderRadius: 4,
        zIndex: 7
      },
      {
        id: 'el_badge_fresh',
        type: 'badge',
        x: 360,
        y: 122,
        width: 85,
        height: 26,
        text: '✓ FRESH',
        color: '#0284c7',
        backgroundColor: '#f0f9ff',
        borderRadius: 4,
        zIndex: 8
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 420,
        y: 42,
        width: 85,
        height: 65,
        imageUrl: truckLogo,
        zIndex: 9
      }
    ]
  },
  {
    id: 'retail_qr',
    name: 'Grab & Go Retail with Logo & QR',
    category: 'retail',
    description: 'Retail packaging label with price tag, truck logo, and menu QR code',
    foodName: 'Artisan Breakfast Burrito',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_logo',
        type: 'image',
        x: 16,
        y: 14,
        width: 75,
        height: 75,
        imageUrl: truckLogo,
        zIndex: 1
      },
      {
        id: 'el_truck_title',
        type: 'text',
        x: 98,
        y: 14,
        width: 300,
        height: 22,
        text: (truckName || 'FOOD TRUCK').toUpperCase(),
        fontSize: 12,
        fontSizePt: 12,
        maxChars: 24,
        fontWeight: 'bold',
        fontFamily: 'Oswald',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_item_title',
        type: 'text',
        x: 98,
        y: 38,
        width: 300,
        height: 32,
        text: '{{food_name}}',
        fontSize: 17,
        fontSizePt: 17,
        maxChars: 22,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#020617',
        zIndex: 3
      },
      {
        id: 'el_price_badge',
        type: 'text',
        x: 98,
        y: 74,
        width: 90,
        height: 26,
        text: '{{price}}',
        fontSize: 14,
        fontSizePt: 14,
        maxChars: 10,
        fontWeight: 'black',
        fontFamily: 'Montserrat',
        color: '#ffffff',
        backgroundColor: '#d97706',
        borderRadius: 6,
        zIndex: 4
      },
      {
        id: 'el_prep_tag',
        type: 'text',
        x: 196,
        y: 76,
        width: 200,
        height: 22,
        text: 'Fresh: {{prep_date}}',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 20,
        fontWeight: 'normal',
        fontFamily: 'Inter',
        color: '#64748b',
        zIndex: 5
      },
      {
        id: 'el_qr',
        type: 'qr',
        x: 418,
        y: 14,
        width: 85,
        height: 85,
        qrUrl: qrUrl,
        zIndex: 6
      },
      {
        id: 'el_qr_caption',
        type: 'text',
        x: 405,
        y: 104,
        width: 110,
        height: 18,
        text: 'SCAN TO ORDER',
        fontSize: 8,
        fontSizePt: 8,
        maxChars: 16,
        fontWeight: 'bold',
        fontFamily: 'Inter',
        color: '#475569',
        zIndex: 7
      },
      {
        id: 'el_divider',
        type: 'shape',
        shapeType: 'divider',
        x: 16,
        y: 124,
        width: 490,
        height: 2,
        borderColor: '#f1f5f9',
        borderWidth: 1,
        zIndex: 8
      },
      {
        id: 'el_sub_exp',
        type: 'text',
        x: 16,
        y: 135,
        width: 400,
        height: 20,
        text: 'Best By: {{exp_date}} | Keep Under {{temp}}',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 40,
        fontWeight: 'bold',
        fontFamily: 'Courier Prime',
        color: '#dc2626',
        zIndex: 9
      }
    ]
  },
  {
    id: 'allergen_safety',
    name: 'Allergen & Health Certified',
    category: 'safety',
    description: 'Health compliance sticker with GF, DF, NF, Vegan badges and verification seal',
    foodName: 'Signature House Salad Bowl',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_frame',
        type: 'shape',
        shapeType: 'rounded_rect',
        x: 10,
        y: 8,
        width: 505,
        height: 184,
        backgroundColor: '#ffffff',
        borderColor: '#10b981',
        borderWidth: 2,
        borderRadius: 8,
        zIndex: 1
      },
      {
        id: 'el_header',
        type: 'text',
        x: 20,
        y: 16,
        width: 320,
        height: 22,
        text: 'HEALTH & ALLERGEN COMPLIANT',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 30,
        fontWeight: 'black',
        fontFamily: 'Inter',
        color: '#047857',
        zIndex: 2
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 20,
        y: 40,
        width: 370,
        height: 32,
        text: '{{food_name}}',
        fontSize: 18,
        fontSizePt: 18,
        maxChars: 24,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 3
      },
      {
        id: 'el_dates',
        type: 'text',
        x: 20,
        y: 76,
        width: 370,
        height: 22,
        text: 'Prep: {{prep_date}}  |  EXP: {{exp_date}}',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 34,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#b91c1c',
        zIndex: 4
      },
      {
        id: 'el_badge_gf',
        type: 'badge',
        x: 20,
        y: 106,
        width: 55,
        height: 26,
        text: 'GF',
        color: '#047857',
        backgroundColor: '#ecfdf5',
        borderRadius: 4,
        zIndex: 5
      },
      {
        id: 'el_badge_df',
        type: 'badge',
        x: 82,
        y: 106,
        width: 55,
        height: 26,
        text: 'DF',
        color: '#0284c7',
        backgroundColor: '#f0f9ff',
        borderRadius: 4,
        zIndex: 6
      },
      {
        id: 'el_badge_vegan',
        type: 'badge',
        x: 144,
        y: 106,
        width: 65,
        height: 26,
        text: 'VEGAN',
        color: '#15803d',
        backgroundColor: '#f0fdf4',
        borderRadius: 4,
        zIndex: 7
      },
      {
        id: 'el_badge_shield',
        type: 'badge',
        x: 216,
        y: 106,
        width: 90,
        height: 26,
        text: '🛡 VERIFIED',
        color: '#047857',
        backgroundColor: '#d1fae5',
        borderRadius: 4,
        zIndex: 8
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 410,
        y: 20,
        width: 85,
        height: 85,
        imageUrl: truckLogo,
        zIndex: 9
      }
    ]
  },
  {
    id: 'catering_bulk',
    name: 'Catering Platter & Bulk Tag',
    category: 'catering',
    description: 'Large event platter label with guest count, event use-by date, and reorder QR',
    foodName: 'Gourmet Taco Catering Platter',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_cat_header',
        type: 'text',
        x: 18,
        y: 14,
        width: 320,
        height: 22,
        text: 'CATERING PLATTER · 25 SERVINGS',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 32,
        fontWeight: 'bold',
        fontFamily: 'Oswald',
        color: '#b45309',
        zIndex: 1
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 18,
        y: 38,
        width: 370,
        height: 36,
        text: '{{food_name}}',
        fontSize: 19,
        fontSizePt: 19,
        maxChars: 24,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_divider',
        type: 'shape',
        shapeType: 'divider',
        x: 18,
        y: 78,
        width: 380,
        height: 3,
        borderColor: '#f59e0b',
        borderWidth: 2,
        zIndex: 3
      },
      {
        id: 'el_staff_info',
        type: 'text',
        x: 18,
        y: 88,
        width: 380,
        height: 22,
        text: 'Chef Prep: {{prep_date}} ({{initials}}) | Event Service Only',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 48,
        fontWeight: 'normal',
        fontFamily: 'Inter',
        color: '#475569',
        zIndex: 4
      },
      {
        id: 'el_exp_tag',
        type: 'text',
        x: 18,
        y: 114,
        width: 300,
        height: 26,
        text: 'DISCARD AFTER: {{exp_date}}',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 26,
        fontWeight: 'black',
        fontFamily: 'Courier Prime',
        color: '#b91c1c',
        zIndex: 5
      },
      {
        id: 'el_qr',
        type: 'qr',
        x: 415,
        y: 20,
        width: 85,
        height: 85,
        qrUrl: qrUrl,
        zIndex: 6
      },
      {
        id: 'el_qr_text',
        type: 'text',
        x: 405,
        y: 110,
        width: 105,
        height: 18,
        text: 'REORDER PLATTER',
        fontSize: 8,
        fontSizePt: 8,
        maxChars: 16,
        fontWeight: 'bold',
        fontFamily: 'Inter',
        color: '#b45309',
        zIndex: 7
      }
    ]
  },
  {
    id: 'cup_seal',
    name: 'Tamper-Evident Cup / Drink Seal',
    category: 'cup',
    description: 'Beverage safety seal strip with logo, tamper seal badge, and prep stamp',
    foodName: 'House Brewed Iced Horchata',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_top_line',
        type: 'shape',
        shapeType: 'divider',
        x: 15,
        y: 12,
        width: 495,
        height: 2,
        borderColor: '#059669',
        borderWidth: 2,
        zIndex: 1
      },
      {
        id: 'el_truck_name',
        type: 'text',
        x: 20,
        y: 22,
        width: 350,
        height: 24,
        text: (truckName || 'FOOD TRUCK').toUpperCase(),
        fontSize: 12,
        fontSizePt: 12,
        maxChars: 28,
        fontWeight: 'bold',
        fontFamily: 'Inter',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_drink_title',
        type: 'text',
        x: 20,
        y: 48,
        width: 380,
        height: 34,
        text: '{{food_name}}',
        fontSize: 18,
        fontSizePt: 18,
        maxChars: 24,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#020617',
        zIndex: 3
      },
      {
        id: 'el_seal_badge',
        type: 'badge',
        x: 20,
        y: 92,
        width: 140,
        height: 30,
        text: '✓ TAMPER SEALED',
        color: '#047857',
        backgroundColor: '#d1fae5',
        borderRadius: 6,
        zIndex: 4
      },
      {
        id: 'el_date_time',
        type: 'text',
        x: 175,
        y: 98,
        width: 230,
        height: 20,
        text: 'Sealed: {{prep_date}} · Consume: 2h',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 32,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#475569',
        zIndex: 5
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 420,
        y: 24,
        width: 80,
        height: 80,
        imageUrl: truckLogo,
        zIndex: 6
      },
      {
        id: 'el_bot_line',
        type: 'shape',
        shapeType: 'divider',
        x: 15,
        y: 186,
        width: 495,
        height: 2,
        borderColor: '#059669',
        borderWidth: 2,
        zIndex: 7
      }
    ]
  },
  {
    id: 'promo_loyalty',
    name: 'Promo & Loyalty QR Tag',
    category: 'promo',
    description: 'Promotional label with discount offer, promotional code, and QR scan link',
    foodName: '15% Off Your Next Meal',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_promo_header',
        type: 'text',
        x: 18,
        y: 14,
        width: 380,
        height: 22,
        text: 'VIP FOODIE REWARD · SCAN & SAVE',
        fontSize: 11,
        fontSizePt: 11,
        maxChars: 34,
        fontWeight: 'black',
        fontFamily: 'Montserrat',
        color: '#d97706',
        zIndex: 1
      },
      {
        id: 'el_discount_title',
        type: 'text',
        x: 18,
        y: 38,
        width: 380,
        height: 36,
        text: '15% OFF NEXT ORDER',
        fontSize: 20,
        fontSizePt: 20,
        maxChars: 22,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_code_box',
        type: 'text',
        x: 18,
        y: 80,
        width: 220,
        height: 28,
        text: 'CODE: TRUCK15',
        fontSize: 12,
        fontSizePt: 12,
        maxChars: 18,
        fontWeight: 'bold',
        fontFamily: 'Courier Prime',
        color: '#ffffff',
        backgroundColor: '#0f172a',
        borderRadius: 6,
        zIndex: 3
      },
      {
        id: 'el_terms',
        type: 'text',
        x: 18,
        y: 116,
        width: 380,
        height: 20,
        text: 'Valid through {{exp_date}} | One per customer',
        fontSize: 10,
        fontSizePt: 10,
        maxChars: 44,
        fontWeight: 'normal',
        fontFamily: 'Inter',
        color: '#64748b',
        zIndex: 4
      },
      {
        id: 'el_qr',
        type: 'qr',
        x: 410,
        y: 16,
        width: 92,
        height: 92,
        qrUrl: qrUrl,
        zIndex: 5
      }
    ]
  },
  {
    id: 'daily_special',
    name: 'Fresh Daily Special & Allergens',
    category: 'prep',
    description: 'Daily rotating kitchen special with GF & Fresh badges, chef initials, and discard time',
    foodName: 'House Smoked Carnitas Tacos',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_tag_banner',
        type: 'text',
        x: 16,
        y: 12,
        width: 250,
        height: 22,
        text: 'DAILY CHEF SPECIAL',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'black',
        fontFamily: 'Montserrat',
        color: '#b45309',
        zIndex: 1
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 16,
        y: 36,
        width: 380,
        height: 34,
        text: '{{food_name}}',
        fontSize: 18,
        fontSizePt: 18,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_prep_info',
        type: 'text',
        x: 16,
        y: 74,
        width: 380,
        height: 22,
        text: 'Cooked: {{prep_date}} ({{initials}}) | Temp: {{temp}}',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#334155',
        zIndex: 3
      },
      {
        id: 'el_badge_gf',
        type: 'badge',
        x: 16,
        y: 104,
        width: 58,
        height: 26,
        text: 'GF',
        fontSize: 14,
        fontSizePt: 10,
        color: '#047857',
        backgroundColor: '#ecfdf5',
        borderRadius: 4,
        zIndex: 4
      },
      {
        id: 'el_badge_fresh',
        type: 'badge',
        x: 82,
        y: 104,
        width: 86,
        height: 26,
        text: '✓ FRESH',
        fontSize: 14,
        fontSizePt: 10,
        color: '#0284c7',
        backgroundColor: '#f0f9ff',
        borderRadius: 4,
        zIndex: 5
      },
      {
        id: 'el_exp_pill',
        type: 'text',
        x: 176,
        y: 104,
        width: 220,
        height: 26,
        text: 'EXP: {{exp_date}}',
        fontSize: 11,
        fontSizePt: 11,
        fontWeight: 'black',
        fontFamily: 'Courier Prime',
        color: '#dc2626',
        backgroundColor: '#fef2f2',
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#fca5a5',
        zIndex: 6
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 418,
        y: 20,
        width: 85,
        height: 75,
        imageUrl: truckLogo,
        zIndex: 7
      }
    ]
  },
  {
    id: 'haccp_walkin',
    name: 'Walk-In HACCP Cold Storage Tag',
    category: 'safety',
    description: 'HACCP food safety sticker with critical temp limit, cold storage bin, and discard stamp',
    foodName: 'Marinated Carne Asada (Batch 4)',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_haccp_title',
        type: 'text',
        x: 16,
        y: 12,
        width: 320,
        height: 22,
        text: 'WALK-IN COLD STORAGE · HACCP LOG',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'black',
        fontFamily: 'Inter',
        color: '#0369a1',
        zIndex: 1
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 16,
        y: 34,
        width: 380,
        height: 34,
        text: '{{food_name}}',
        fontSize: 17,
        fontSizePt: 17,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_temp_badge',
        type: 'badge',
        x: 16,
        y: 72,
        width: 100,
        height: 26,
        text: '❄ < 41°F',
        fontSize: 14,
        fontSizePt: 10,
        color: '#0369a1',
        backgroundColor: '#e0f2fe',
        borderRadius: 4,
        zIndex: 3
      },
      {
        id: 'el_prep_stamp',
        type: 'text',
        x: 124,
        y: 74,
        width: 270,
        height: 22,
        text: 'Prep Date: {{prep_date}} ({{initials}})',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#334155',
        zIndex: 4
      },
      {
        id: 'el_exp_box',
        type: 'text',
        x: 16,
        y: 108,
        width: 380,
        height: 30,
        text: 'DISCARD BY: {{exp_date}} (7 DAYS MAX)',
        fontSize: 11,
        fontSizePt: 11,
        fontWeight: 'black',
        fontFamily: 'Courier Prime',
        color: '#b91c1c',
        backgroundColor: '#fff1f2',
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#fecdd3',
        zIndex: 5
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 418,
        y: 20,
        width: 85,
        height: 75,
        imageUrl: truckLogo,
        zIndex: 6
      }
    ]
  },
  {
    id: 'bakery_fresh',
    name: 'Artisan Bakery & Baked Fresh Tag',
    category: 'prep',
    description: 'Bakery tag with baked-on timestamp, baker initials, and consumer freshness guarantee',
    foodName: 'Cinnamon Sugar Churros',
    elements: (truckName, truckLogo, qrUrl) => [
      {
        id: 'el_bakery_header',
        type: 'text',
        x: 18,
        y: 14,
        width: 320,
        height: 22,
        text: 'BAKED FRESH DAILY',
        fontSize: 11,
        fontSizePt: 11,
        fontWeight: 'black',
        fontFamily: 'Montserrat',
        color: '#d97706',
        zIndex: 1
      },
      {
        id: 'el_food_title',
        type: 'text',
        x: 18,
        y: 38,
        width: 370,
        height: 34,
        text: '{{food_name}}',
        fontSize: 18,
        fontSizePt: 18,
        fontWeight: 'black',
        fontFamily: 'Poppins',
        color: '#0f172a',
        zIndex: 2
      },
      {
        id: 'el_badge_fresh',
        type: 'badge',
        x: 18,
        y: 78,
        width: 90,
        height: 26,
        text: '👨‍🍳 FRESH PREP',
        fontSize: 14,
        fontSizePt: 10,
        color: '#0f172a',
        backgroundColor: '#f1f5f9',
        borderRadius: 4,
        zIndex: 3
      },
      {
        id: 'el_bake_info',
        type: 'text',
        x: 116,
        y: 80,
        width: 270,
        height: 22,
        text: 'Baked: {{prep_date}} by {{initials}}',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'bold',
        fontFamily: 'Roboto Mono',
        color: '#475569',
        zIndex: 4
      },
      {
        id: 'el_best_by',
        type: 'text',
        x: 18,
        y: 112,
        width: 370,
        height: 24,
        text: 'Best enjoyed by: {{exp_date}}',
        fontSize: 10,
        fontSizePt: 10,
        fontWeight: 'bold',
        fontFamily: 'Inter',
        color: '#b45309',
        zIndex: 5
      },
      {
        id: 'el_logo',
        type: 'image',
        x: 418,
        y: 20,
        width: 85,
        height: 75,
        imageUrl: truckLogo,
        zIndex: 6
      }
    ]
  }
];

export const CustomLabelDesigner: React.FC<CustomLabelDesignerProps> = ({
  truck,
  ownerId,
  initialTemplate,
  onSaved,
  onBackToGallery
}) => {
  // Preload popular fonts on component mount
  useEffect(() => {
    googleFontManager.preloadPopularFonts();
  }, []);

  // Canvas size specifications (Avery 5160: 2.625" x 1.000", aspect ratio 2.625:1)
  const CANVAS_WIDTH_PX = 525;
  const CANVAS_HEIGHT_PX = 200;

  // Zoom scale state
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  // Label Form / Metadata State
  const [templateName, setTemplateName] = useState<string>(initialTemplate?.templateName || 'Custom Kitchen Label');
  const [foodName, setFoodName] = useState<string>(initialTemplate?.foodName || 'Sliced Organic Tomatoes');
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState<boolean>(false);

  // Prep & Expiration Dates
  const [prepDate, setPrepDate] = useState<string>(() => {
    if (initialTemplate?.prepDate) {
      return typeof initialTemplate.prepDate === 'string'
        ? initialTemplate.prepDate.substring(0, 10)
        : new Date(initialTemplate.prepDate as any).toISOString().substring(0, 10);
    }
    return new Date().toISOString().substring(0, 10);
  });
  const [expDate, setExpDate] = useState<string>(() => {
    if (initialTemplate?.expirationDate) {
      return typeof initialTemplate.expirationDate === 'string'
        ? initialTemplate.expirationDate.substring(0, 10)
        : new Date(initialTemplate.expirationDate as any).toISOString().substring(0, 10);
    }
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().substring(0, 10);
  });

  const [employeeInitials, setEmployeeInitials] = useState<string>(initialTemplate?.employeeInitials || 'JS');
  const [tempLog, setTempLog] = useState<string>(initialTemplate?.tempLog || '38°F (Refrigerated)');
  const [price, setPrice] = useState<number>(initialTemplate?.price || 12.99);

  // Active Truck Logo
  const [activeLogoUrl, setActiveLogoUrl] = useState<string>(truck.logo || truck.image || '');

  // Dynamic QR Target URL
  const [qrTargetUrl, setQrTargetUrl] = useState<string>(
    initialTemplate?.qrTargetUrl || `${window.location.origin}/trucks/${truck.id}`
  );
  const [qrPreviewDataUrl, setQrPreviewDataUrl] = useState<string>('');

  // Default Canvas Elements
  const getDefaultElements = (): CanvasElement[] => {
    const defaultTpl = DEFAULT_DESIGNER_TEMPLATES[0];
    return defaultTpl.elements(truck.name, activeLogoUrl, qrTargetUrl);
  };

  // Canvas Elements Collection
  const [elements, setElements] = useState<CanvasElement[]>(() => {
    if (initialTemplate?.elements && initialTemplate.elements.length > 0) {
      return initialTemplate.elements;
    }
    return getDefaultElements();
  });

  // Selected element ID
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  // Dragging State
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [snapGuides, setSnapGuides] = useState<{
    verticalCenter?: boolean;
    horizontalCenter?: boolean;
    leftMargin?: boolean;
  }>({});

  // Resizing State
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [resizeStart, setResizeStart] = useState<{ width: number; height: number; mouseX: number; mouseY: number }>({
    width: 0,
    height: 0,
    mouseX: 0,
    mouseY: 0
  });

  // Canvas Reference
  const canvasRef = useRef<HTMLDivElement>(null);

  // Save Status & Unsaved Changes Tracking
  // Rule: Save to cloud ONLY when user hits "Save Design"
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'idle' | 'saving' | 'success' | 'error'; message?: string }>({
    type: 'idle'
  });

  const markAsChanged = useCallback(() => {
    setHasUnsavedChanges(true);
  }, []);

  // Template Preset Modal State
  const [showTemplateModal, setShowTemplateModal] = useState<boolean>(false);

  // Avery 30-Up Sheet Preview & Print Modal State
  const [showSheetModal, setShowSheetModal] = useState<boolean>(false);
  const [sheetViewMode, setSheetViewMode] = useState<'sheet' | 'magnified'>('sheet');
  const [selectedSheetSlots, setSelectedSheetSlots] = useState<Set<number>>(() => {
    const all = new Set<number>();
    for (let i = 0; i < 30; i++) all.add(i);
    return all;
  });
  const [printingStatus, setPrintingStatus] = useState<'idle' | 'printing' | 'downloading'>('idle');
  const [printRenderMode, setPrintRenderMode] = useState<'pixel_match' | 'vector'>('pixel_match');
  const [fontScaleMultiplier] = useState<number>(1.0); // Exact 1:1 scale (no optical boost)
  const [capturedLabelUrl, setCapturedLabelUrl] = useState<string | null>(null);
  const [isCapturingScreen, setIsCapturingScreen] = useState<boolean>(false);
  const [liveSyncTick, setLiveSyncTick] = useState<number>(0);

  // Inspector Tabs: Properties vs Layers
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'layers'>('properties');
  const [isCustomTemp, setIsCustomTemp] = useState<boolean>(false);
  const [layerDeleteConfirmId, setLayerDeleteConfirmId] = useState<string | null>(null);

  // Synchronize component state whenever initialTemplate prop updates (reopening from gallery)
  useEffect(() => {
    if (initialTemplate) {
      if (initialTemplate.elements && initialTemplate.elements.length > 0) {
        setElements(initialTemplate.elements);
      } else {
        setElements(getDefaultElements());
      }
      setTemplateName(initialTemplate.templateName || 'Custom Kitchen Label');
      setFoodName(initialTemplate.foodName || 'Sliced Organic Tomatoes');
      if (initialTemplate.prepDate) {
        const pDate = typeof initialTemplate.prepDate === 'string'
          ? initialTemplate.prepDate.substring(0, 10)
          : new Date(initialTemplate.prepDate as any).toISOString().substring(0, 10);
        setPrepDate(pDate);
      }
      if (initialTemplate.expirationDate) {
        const eDate = typeof initialTemplate.expirationDate === 'string'
          ? initialTemplate.expirationDate.substring(0, 10)
          : new Date(initialTemplate.expirationDate as any).toISOString().substring(0, 10);
        setExpDate(eDate);
      }
      setEmployeeInitials(initialTemplate.employeeInitials || 'JS');
      setTempLog(initialTemplate.tempLog || '38°F (Refrigerated)');
      if (initialTemplate.price !== undefined) setPrice(initialTemplate.price);
      if (initialTemplate.qrTargetUrl) setQrTargetUrl(initialTemplate.qrTargetUrl);
      if (initialTemplate.previewDataUrl) setCapturedLabelUrl(initialTemplate.previewDataUrl);
    }
  }, [initialTemplate]);

  // High-Resolution 300 DPI DOM Screen Capture Engine
  const captureHighResCanvas = useCallback(async (): Promise<string | null> => {
    if (!canvasRef.current) return null;
    setIsCapturingScreen(true);
    try {
      // Clear selection so no bounding outline or drag handles appear in output
      setSelectedElementId(null);
      // Allow React state flush
      await new Promise(r => setTimeout(r, 60));

      const dataUrl = await toPng(canvasRef.current, {
        pixelRatio: 3.0, // 300+ DPI razor-sharp print quality
        quality: 1.0,
        backgroundColor: '#ffffff',
        cacheBust: true,
        skipFonts: true, // Prevents SecurityError when parsing cross-origin Google Fonts CSS rules
        filter: (node: HTMLElement) => {
          if (!node) return true;
          if (node.getAttribute && node.getAttribute('data-capture-ignore') === 'true') {
            return false;
          }
          if (node.classList && (
            node.classList.contains('snap-guide') ||
            node.classList.contains('selection-adornment')
          )) {
            return false;
          }
          return true;
        }
      });
      setCapturedLabelUrl(dataUrl);
      return dataUrl;
    } catch (err) {
      console.warn('DOM capture toPng failed, falling back to canvas renderer:', err);
      try {
        const fallbackCanvas = await labelSheetPrinter.renderLabelToCanvas(
          {
            elements,
            canvasWidthPx: CANVAS_WIDTH_PX,
            canvasHeightPx: CANVAS_HEIGHT_PX,
            truckName: truck.name,
            truckLogo: activeLogoUrl,
            foodName,
            prepDate,
            expDate,
            employeeInitials,
            tempLog,
            price,
            qrTargetUrl
          },
          300,
          1.0
        );
        const fallbackDataUrl = fallbackCanvas.toDataURL('image/png', 1.0);
        setCapturedLabelUrl(fallbackDataUrl);
        return fallbackDataUrl;
      } catch (fallbackErr) {
        console.warn('Canvas fallback rendering also failed:', fallbackErr);
        return null;
      }
    } finally {
      setIsCapturingScreen(false);
    }
  }, [elements, truck.name, activeLogoUrl, foodName, prepDate, expDate, employeeInitials, tempLog, price, qrTargetUrl]);

  // Sheet grid measurement for responsive preview scale
  const sheetGridRef = useRef<HTMLDivElement>(null);
  const [slotScale, setSlotScale] = useState<number>(0.42);

  useEffect(() => {
    if (!showSheetModal) return;
    captureHighResCanvas();
    if (!sheetGridRef.current) return;
    const updateScale = () => {
      if (sheetGridRef.current) {
        const gridWidth = sheetGridRef.current.clientWidth;
        const colWidth = (gridWidth - 16) / 3;
        const newScale = Math.max(0.25, Math.min(0.65, colWidth / CANVAS_WIDTH_PX));
        setSlotScale(newScale);
      }
    };
    updateScale();
    let rafId: number | null = null;
    const obs = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateScale);
    });
    obs.observe(sheetGridRef.current);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [showSheetModal, captureHighResCanvas]);

  // Load Menu Items for Food Dropdown Selector
  useEffect(() => {
    if (!truck.id) return;
    let active = true;
    setLoadingMenu(true);
    menuItemService.getMenuByTruck(truck.id).then(items => {
      if (active) {
        setMenuItems(items);
        setLoadingMenu(false);
      }
    }).catch(err => {
      console.warn('Failed to load menu items:', err);
      if (active) setLoadingMenu(false);
    });
    return () => { active = false; };
  }, [truck.id]);

  // Regenerate QR preview when target URL changes
  useEffect(() => {
    let active = true;
    const safeQrUrl = sanitizePublicQrUrl(qrTargetUrl, `${window.location.origin}/trucks/${truck.id}`).url;
    qrCodeService.generateDataUrl(safeQrUrl, {
      fgColor: '#0f172a',
      bgColor: '#ffffff',
      width: 250
    }).then(url => {
      if (active) setQrPreviewDataUrl(url);
    }).catch(err => {
      console.warn('QR generation error:', err);
    });
    return () => { active = false; };
  }, [qrTargetUrl, truck.id]);

  // Selected Element Shortcut
  const selectedElement = elements.find(el => el.id === selectedElementId) || null;

  // Ensure active element's font is loaded
  useEffect(() => {
    if (selectedElement?.fontFamily) {
      const match = CURATED_GOOGLE_FONTS.find(f => f.name.toLowerCase() === selectedElement.fontFamily?.toLowerCase());
      if (match) {
        googleFontManager.loadFont(match.id);
      }
    }
  }, [selectedElement?.fontFamily]);

  // ---------------------------------------------------------------------------
  // Date Helpers for Awesome Date Selectors
  // ---------------------------------------------------------------------------
  const calculateShelfLifeDays = (prep: string, exp: string): number => {
    try {
      const p = new Date(prep);
      const e = new Date(exp);
      const diffTime = e.getTime() - p.getTime();
      return Math.round(diffTime / (1000 * 60 * 60 * 24));
    } catch (_) {
      return 0;
    }
  };

  const setDateOffset = (baseDateStr: string, daysOffset: number): string => {
    const base = new Date(baseDateStr || new Date());
    base.setDate(base.getDate() + daysOffset);
    return base.toISOString().substring(0, 10);
  };

  const formatFriendlyDate = (dateStr: string): string => {
    if (!dateStr) return '';
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    } catch (_) {
      return dateStr;
    }
  };

  const shelfLifeDays = calculateShelfLifeDays(prepDate, expDate);

  const handleUpdateFoodName = (newName: string, newPrice?: number) => {
    setFoodName(newName);
    if (newPrice !== undefined && newPrice > 0) setPrice(newPrice);
    setElements(prev => prev.map(el => {
      if (el.type === 'text' && (el.id === 'el_food_title' || el.id === 'el_item_title' || el.id === 'el_drink_title')) {
        return { ...el, text: newName };
      }
      return el;
    }));
    markAsChanged();
  };

  // ---------------------------------------------------------------------------
  // Firestore Persistence (SAVED ONLY UPON USER CLICKING "Save Design")
  // Saves to both label_templates AND kitchen_labels (so it appears in Label Gallery)
  // ---------------------------------------------------------------------------
  const performSave = useCallback(async () => {
    setSaveStatus({ type: 'saving', message: 'Saving label design to Label Gallery...' });
    try {
      const templateId = initialTemplate?.id || `tpl_${Date.now()}`;
      const screenCapture = await captureHighResCanvas();
      const previewUrl = screenCapture || capturedLabelUrl || activeLogoUrl || qrPreviewDataUrl;
      
      // 1. Save Full WYSIWYG Template
      const savedDoc = await labelTemplateService.saveLabelTemplate({
        id: templateId,
        ownerId,
        truckId: truck.id,
        truckName: truck.name,
        templateName: templateName.trim() || 'Custom Kitchen Label',
        presetType: 'custom',
        purposeStyle: 'kitchen_log',
        canvasWidthPx: CANVAS_WIDTH_PX,
        canvasHeightInches: 1.0,
        canvasWidthInches: 2.625,
        aspectRatio: '2.625:1',
        elements,
        foodName,
        prepDate,
        expirationDate: expDate,
        employeeInitials,
        tempLog,
        price,
        qrTargetUrl,
        previewDataUrl: previewUrl
      });

      // 2. Also save into kitchen_labels collection so it appears directly in Label Gallery!
      await kitchenLabelService.saveLabel({
        id: templateId,
        truckId: truck.id,
        name: templateName.trim() || foodName || 'Custom Designed Label',
        category: 'designer',
        isDesignerLabel: true,
        elements,
        canvasWidthPx: CANVAS_WIDTH_PX,
        previewDataUrl: previewUrl,
        sheetType: '5160',
        fontFamily: 'sans',
        fontSizeScale: 1.0,
        scaleToFit: true,
        showLogo: Boolean(activeLogoUrl),
        showBorder: true,
        showTemp: Boolean(tempLog),
        prepDate,
        expDate,
        foodItemName: foodName,
        storageTemp: tempLog,
        qrDestination: 'custom',
        customQrUrl: qrTargetUrl,
        logoUrl: activeLogoUrl
      });

      setHasUnsavedChanges(false);
      setSaveStatus({ type: 'success', message: '✓ Design saved to Label Gallery!' });
      if (onSaved) onSaved(savedDoc);
      setTimeout(() => setSaveStatus({ type: 'idle' }), 3500);
    } catch (err: any) {
      console.error('Error saving label design:', err);
      setSaveStatus({ type: 'error', message: err?.message || 'Failed to save label design.' });
    }
  }, [initialTemplate?.id, ownerId, truck.id, truck.name, templateName, elements, foodName, prepDate, expDate, employeeInitials, tempLog, price, qrTargetUrl, activeLogoUrl, qrPreviewDataUrl, onSaved]);

  const handleManualSave = () => {
    performSave();
  };

  // ---------------------------------------------------------------------------
  // Canvas Element Insertion Handlers
  // ---------------------------------------------------------------------------
  const handleAddTextBox = () => {
    const newEl: CanvasElement = {
      id: `text_${Date.now()}`,
      type: 'text',
      x: 30,
      y: 40,
      width: 220,
      height: 34,
      text: 'Custom Text Box',
      fontSize: 16,
      fontSizePt: 12,
      fontWeight: 'bold',
      fontFamily: 'Inter',
      color: '#0f172a',
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    markAsChanged();
  };

  const handleAddLogoElement = () => {
    const existingLogo = elements.find(el => el.type === 'image');
    if (existingLogo) {
      setSelectedElementId(existingLogo.id);
      return;
    }
    const newEl: CanvasElement = {
      id: `logo_${Date.now()}`,
      type: 'image',
      x: 400,
      y: 45,
      width: 90,
      height: 90,
      imageUrl: activeLogoUrl,
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    markAsChanged();
  };

  const handleAddQrElement = () => {
    const existingQr = elements.find(el => el.type === 'qr');
    if (existingQr) {
      setSelectedElementId(existingQr.id);
      return;
    }
    const newEl: CanvasElement = {
      id: `qr_${Date.now()}`,
      type: 'qr',
      x: 420,
      y: 35,
      width: 80,
      height: 80,
      qrUrl: qrTargetUrl,
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    markAsChanged();
  };

  const handleAddBadgeElement = (badge: typeof SAFETY_BADGES[0]) => {
    const newEl: CanvasElement = {
      id: `badge_${Date.now()}_${badge.id}`,
      type: 'badge',
      x: 20 + Math.floor(Math.random() * 40),
      y: 150,
      width: 75,
      height: 28,
      text: badge.text,
      color: badge.color,
      backgroundColor: badge.bg,
      fontSize: 14,
      fontSizePt: 10,
      fontWeight: 'bold',
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    markAsChanged();
  };

  const handleAddShape = (shapeType: 'rectangle' | 'rounded_rect' | 'circle' | 'line' | 'divider') => {
    const isLine = shapeType === 'line' || shapeType === 'divider';
    const newEl: CanvasElement = {
      id: `shape_${Date.now()}`,
      type: 'shape',
      shapeType,
      x: 30,
      y: isLine ? 80 : 35,
      width: isLine ? 320 : 120,
      height: isLine ? 4 : 55,
      color: '#0f172a',
      backgroundColor: isLine ? 'transparent' : '#f8fafc',
      borderColor: '#0f172a',
      borderWidth: 2,
      borderRadius: shapeType === 'rounded_rect' ? 8 : shapeType === 'circle' ? 999 : 0,
      borderStyle: 'solid',
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    markAsChanged();
  };

  // Load a Default Template Preset
  const handleApplyPreset = (preset: DesignerTemplatePreset) => {
    const newElements = preset.elements(truck.name, activeLogoUrl, qrTargetUrl);
    setElements(newElements);
    setFoodName(preset.foodName);
    setTemplateName(preset.name);
    setSelectedElementId(null);
    setShowTemplateModal(false);
    markAsChanged();
  };

  // Duplicate Selected Element
  const handleDuplicateElement = (id: string) => {
    const target = elements.find(el => el.id === id);
    if (!target) return;
    const duplicated: CanvasElement = {
      ...target,
      id: `${target.type}_${Date.now()}`,
      x: Math.min(CANVAS_WIDTH_PX - target.width, target.x + 15),
      y: Math.min(CANVAS_HEIGHT_PX - target.height, target.y + 15),
      zIndex: elements.length + 1
    };
    setElements(prev => [...prev, duplicated]);
    setSelectedElementId(duplicated.id);
    markAsChanged();
  };

  // Delete Element
  const handleDeleteElement = (id: string) => {
    setElements(prev => prev.filter(el => el.id !== id));
    if (selectedElementId === id) setSelectedElementId(null);
    setLayerDeleteConfirmId(null);
    markAsChanged();
  };

  // Reorder Z-Index
  const handleBringForward = (id: string) => {
    setElements(prev => {
      const idx = prev.findIndex(el => el.id === id);
      if (idx === -1 || idx === prev.length - 1) return prev;
      const copy = [...prev];
      const item = copy.splice(idx, 1)[0];
      copy.splice(idx + 1, 0, item);
      return copy.map((el, i) => ({ ...el, zIndex: i + 1 }));
    });
    markAsChanged();
  };

  const handleSendBackward = (id: string) => {
    setElements(prev => {
      const idx = prev.findIndex(el => el.id === id);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const item = copy.splice(idx, 1)[0];
      copy.splice(idx - 1, 0, item);
      return copy.map((el, i) => ({ ...el, zIndex: i + 1 }));
    });
    markAsChanged();
  };

  // Reorder Z-Index: Bring to absolute Front (topmost)
  const handleBringToFront = (id: string) => {
    setElements(prev => {
      const idx = prev.findIndex(el => el.id === id);
      if (idx === -1 || idx === prev.length - 1) return prev;
      const copy = [...prev];
      const item = copy.splice(idx, 1)[0];
      copy.push(item);
      return copy.map((el, i) => ({ ...el, zIndex: i + 1 }));
    });
    markAsChanged();
  };

  // Reorder Z-Index: Send to absolute Back (bottommost)
  const handleSendToBack = (id: string) => {
    setElements(prev => {
      const idx = prev.findIndex(el => el.id === id);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const item = copy.splice(idx, 1)[0];
      copy.unshift(item);
      return copy.map((el, i) => ({ ...el, zIndex: i + 1 }));
    });
    markAsChanged();
  };

  // Toggle Layer Visibility
  const handleToggleVisibility = (id: string) => {
    setElements(prev =>
      prev.map(el => (el.id === id ? { ...el, hidden: !el.hidden } : el))
    );
    markAsChanged();
  };

  // Toggle Layer Lock
  const handleToggleLock = (id: string) => {
    setElements(prev =>
      prev.map(el => (el.id === id ? { ...el, locked: !el.locked } : el))
    );
    markAsChanged();
  };

  // Calculate Element Character Statistics & Warning State
  const getElementCharStats = (el: CanvasElement) => {
    const raw = el.text || '';
    const rendered = renderTextContent(raw);
    const max = el.maxChars || (el.type === 'date_banner' ? 18 : 22);
    const current = rendered.length;
    const isExceeded = current > max;
    return { raw, rendered, current, max, isExceeded };
  };

  // Update Specific Property on Selected Element
  const updateSelectedElement = (updates: Partial<CanvasElement>) => {
    if (!selectedElementId) return;
    setElements(prev =>
      prev.map(el => (el.id === selectedElementId ? { ...el, ...updates } : el))
    );
    markAsChanged();
  };

  // Handle Logo Image Upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setActiveLogoUrl(result);
      setElements(prev =>
        prev.map(el => (el.type === 'image' ? { ...el, imageUrl: result } : el))
      );
      markAsChanged();
    };
    reader.readAsDataURL(file);
  };

  // ---------------------------------------------------------------------------
  // Drag Mechanics with Magnetic Snapping Guides
  // ---------------------------------------------------------------------------
  const handlePointerDown = (e: React.PointerEvent, elId: string) => {
    e.stopPropagation();
    setSelectedElementId(elId);

    const el = elements.find(item => item.id === elId);
    if (!el || el.locked || !canvasRef.current) return;

    setIsDragging(true);

    const rect = canvasRef.current.getBoundingClientRect();
    const scale = rect.width / CANVAS_WIDTH_PX;

    setDragOffset({
      x: (e.clientX - rect.left) / scale - el.x,
      y: (e.clientY - rect.top) / scale - el.y
    });

    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch (_) {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !selectedElementId || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const scale = rect.width / CANVAS_WIDTH_PX;

    const mouseCanvasX = (e.clientX - rect.left) / scale;
    const mouseCanvasY = (e.clientY - rect.top) / scale;

    let newX = mouseCanvasX - dragOffset.x;
    let newY = mouseCanvasY - dragOffset.y;

    const currentEl = elements.find(item => item.id === selectedElementId);
    const elWidth = currentEl ? currentEl.width : 50;
    const elHeight = currentEl ? currentEl.height : 30;

    newX = Math.max(0, Math.min(CANVAS_WIDTH_PX - elWidth, newX));
    newY = Math.max(0, Math.min(CANVAS_HEIGHT_PX - elHeight, newY));

    const centerX = CANVAS_WIDTH_PX / 2;
    const centerY = CANVAS_HEIGHT_PX / 2;
    const snapThreshold = 6;
    const guides: typeof snapGuides = {};

    if (Math.abs(newX + elWidth / 2 - centerX) < snapThreshold) {
      newX = centerX - elWidth / 2;
      guides.verticalCenter = true;
    }
    if (Math.abs(newY + elHeight / 2 - centerY) < snapThreshold) {
      newY = centerY - elHeight / 2;
      guides.horizontalCenter = true;
    }
    if (Math.abs(newX - 16) < snapThreshold) {
      newX = 16;
      guides.leftMargin = true;
    }

    setSnapGuides(guides);

    setElements(prev =>
      prev.map(item => (item.id === selectedElementId ? { ...item, x: newX, y: newY } : item))
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      setIsDragging(false);
      setSnapGuides({});
      markAsChanged();
    }
    if (isResizing) {
      setIsResizing(false);
      markAsChanged();
    }
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch (_) {}
  };

  // Resize Handle Trigger
  const handleResizeStart = (e: React.PointerEvent, el: CanvasElement) => {
    e.stopPropagation();
    setIsResizing(true);
    setResizeStart({
      width: el.width,
      height: el.height,
      mouseX: e.clientX,
      mouseY: e.clientY
    });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleResizeMove = (e: React.PointerEvent) => {
    if (!isResizing || !selectedElementId || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const scale = rect.width / CANVAS_WIDTH_PX;

    const deltaX = (e.clientX - resizeStart.mouseX) / scale;
    const deltaY = (e.clientY - resizeStart.mouseY) / scale;

    const newWidth = Math.max(20, Math.min(CANVAS_WIDTH_PX - 10, resizeStart.width + deltaX));
    const newHeight = Math.max(4, Math.min(CANVAS_HEIGHT_PX - 10, resizeStart.height + deltaY));

    setElements(prev =>
      prev.map(item =>
        item.id === selectedElementId ? { ...item, width: newWidth, height: newHeight } : item
      )
    );
  };

  // Token substitution for WYSIWYG text preview
  const renderTextContent = (rawText?: string) => {
    if (!rawText) return '';
    return rawText
      .replace(/\{\{food_name\}\}/gi, foodName || 'Organic Tomatoes')
      .replace(/\{\{truck_name\}\}/gi, truck.name || 'Food Truck')
      .replace(/\{\{prep_date\}\}/gi, prepDate)
      .replace(/\{\{exp_date\}\}/gi, expDate)
      .replace(/\{\{initials\}\}/gi, employeeInitials)
      .replace(/\{\{temp\}\}/gi, tempLog)
      .replace(/\{\{price\}\}/gi, price ? `$${price.toFixed(2)}` : '$0.00');
  };

  // Construct label dataset for sheet generator
  const getDesignerLabelData = (): DesignerLabelData => ({
    elements,
    canvasWidthPx: CANVAS_WIDTH_PX,
    canvasHeightPx: CANVAS_HEIGHT_PX,
    truckName: truck.name,
    truckLogo: activeLogoUrl,
    foodName,
    prepDate,
    expDate,
    employeeInitials,
    tempLog,
    price,
    qrTargetUrl
  });

  // Handle Sheet Print
  const handlePrintSheet = async () => {
    setPrintingStatus('printing');
    try {
      const screenCapture = await captureHighResCanvas();
      await labelSheetPrinter.printCustomAverySheet(
        { ...getDesignerLabelData(), screenCaptureDataUrl: screenCapture || capturedLabelUrl || undefined },
        selectedSheetSlots,
        { renderMode: printRenderMode, targetDpi: 300, fontScaleMultiplier: 1.0, screenCaptureDataUrl: screenCapture || capturedLabelUrl || undefined }
      );
    } catch (e) {
      console.error('Print sheet error:', e);
    } finally {
      setPrintingStatus('idle');
    }
  };

  // Handle Sheet Download
  const handleDownloadSheetPdf = async () => {
    setPrintingStatus('downloading');
    try {
      const screenCapture = await captureHighResCanvas();
      await labelSheetPrinter.downloadCustomAveryPdf(
        { ...getDesignerLabelData(), screenCaptureDataUrl: screenCapture || capturedLabelUrl || undefined },
        templateName,
        selectedSheetSlots,
        { renderMode: printRenderMode, targetDpi: 300, fontScaleMultiplier: 1.0, screenCaptureDataUrl: screenCapture || capturedLabelUrl || undefined }
      );
    } catch (e) {
      console.error('Download PDF error:', e);
    } finally {
      setPrintingStatus('idle');
    }
  };

  // Toggle individual slot on 30-up Avery sheet
  const toggleSheetSlot = (index: number) => {
    setSelectedSheetSlots(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const selectAllSlots = () => {
    const all = new Set<number>();
    for (let i = 0; i < 30; i++) all.add(i);
    setSelectedSheetSlots(all);
  };

  const clearAllSlots = () => {
    setSelectedSheetSlots(new Set());
  };

  const selectTopHalf = () => {
    const s = new Set<number>();
    for (let i = 0; i < 15; i++) s.add(i);
    setSelectedSheetSlots(s);
  };

  const selectBottomHalf = () => {
    const s = new Set<number>();
    for (let i = 15; i < 30; i++) s.add(i);
    setSelectedSheetSlots(s);
  };

  const selectColumn = (colIndex: number) => {
    const s = new Set(selectedSheetSlots);
    for (let r = 0; r < 10; r++) {
      s.add(r * 3 + colIndex);
    }
    setSelectedSheetSlots(s);
  };

  // Identify any text elements exceeding their max character limits
  const exceededElements = elements.filter(el => {
    if (el.type !== 'text' && el.type !== 'date_banner') return false;
    const { isExceeded } = getElementCharStats(el);
    return isExceeded;
  });

  return (
    <div className="space-y-6">

      {/* --------------------------------------------------------------------- */}
      {/* 1. TOP HEADER & STUDIO ACTIONS BAR                                    */}
      {/* --------------------------------------------------------------------- */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          {onBackToGallery && (
            <button
              type="button"
              onClick={onBackToGallery}
              className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-2xl transition cursor-pointer"
              title="Return to Label Gallery"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <div className="p-3 bg-gradient-to-br from-amber-500 to-amber-600 rounded-2xl text-slate-950 font-black shadow-lg">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2.5">
              <input
                type="text"
                value={templateName}
                onChange={e => {
                  setTemplateName(e.target.value);
                  markAsChanged();
                }}
                className="text-lg font-black bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-500 focus:outline-none px-1 text-white tracking-tight"
                placeholder="Label Template Title"
              />
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                WYSIWYG 5160
              </span>
            </div>
            <p className="text-xs text-slate-400 pl-1 mt-0.5">
              Drag-and-drop text boxes, high-resolution logo, Google Fonts, and Avery 5160 (1" × 2.625" · 30-up) print engine.
            </p>
          </div>
        </div>

        {/* Action Buttons: Save & Print Sheet Modal */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Unsaved Changes Indicator */}
          {hasUnsavedChanges && saveStatus.type === 'idle' && (
            <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-300 border border-amber-500/20 flex items-center space-x-1.5 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Unsaved Changes</span>
            </span>
          )}

          {saveStatus.message && (
            <span
              className={`text-xs font-bold px-3 py-1.5 rounded-xl animate-fade-in ${
                saveStatus.type === 'success'
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : saveStatus.type === 'error'
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                  : 'bg-blue-500/10 text-blue-300 border border-blue-500/20'
              }`}
            >
              {saveStatus.message}
            </span>
          )}

          {/* Quick jump to gallery after save */}
          {saveStatus.type === 'success' && onBackToGallery && (
            <button
              type="button"
              onClick={onBackToGallery}
              className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition flex items-center space-x-1 cursor-pointer"
            >
              <span>View in Gallery</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Load Default Templates Button */}
          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold rounded-2xl text-xs transition flex items-center space-x-2 cursor-pointer shadow-sm"
          >
            <LayoutGrid className="w-4 h-4 text-amber-400" />
            <span>Templates</span>
          </button>

          {/* Explicit Save Design to Cloud Button */}
          <button
            type="button"
            onClick={handleManualSave}
            disabled={saveStatus.type === 'saving'}
            className={`px-4 py-2.5 font-bold rounded-2xl text-xs transition flex items-center space-x-2 cursor-pointer disabled:opacity-50 ${
              hasUnsavedChanges
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg ring-2 ring-emerald-400/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
            }`}
          >
            <Save className="w-4 h-4" />
            <span>{hasUnsavedChanges ? 'Save Design' : 'Save Design'}</span>
          </button>

          {/* Print 30-Up Sheet Modal Button */}
          <button
            type="button"
            onClick={() => setShowSheetModal(true)}
            className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-xs shadow-lg transition flex items-center space-x-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print 30-Up Sheet (Avery 5160)</span>
          </button>
        </div>
      </div>

      {/* --------------------------------------------------------------------- */}
      {/* 1.5 UNIFIED KITCHEN & FOOD SELECTOR BAR (ALL CONTROLS AT THE TOP)    */}
      {/* --------------------------------------------------------------------- */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl text-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-500/15 text-amber-400 border border-amber-500/25 rounded-xl">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-sm uppercase tracking-wider text-white">
                Food & Kitchen Batch Selectors
              </h3>
              <p className="text-[11px] text-slate-400">
                All prep, expiration, temperature, and food item settings update the label in real time.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <span className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold flex items-center space-x-1.5 ${
              shelfLifeDays < 0
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
            }`}>
              <span>⏱</span>
              <span>{shelfLifeDays < 0 ? '⚠ Past Exp Date' : shelfLifeDays === 0 ? 'Same-Day Prep' : `${shelfLifeDays} Days Shelf Life`}</span>
            </span>

            <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">
              💾 Manual Save Required
            </span>
          </div>
        </div>

        {/* SELECTOR OPTIONS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          
          {/* 1. FOOD ITEM NAME & MENU PICKER (4 COLS) */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label className="text-slate-400 font-bold flex items-center space-x-1.5">
                <span>Food Item Name:</span>
                <span className="text-[10px] text-amber-400 font-normal">
                  (Live from {truck.name})
                </span>
              </label>
            </div>

            <select
              value={selectedMenuItemId}
              onChange={e => {
                const id = e.target.value;
                setSelectedMenuItemId(id);
                const foundMenu = menuItems.find(m => m.id === id);
                if (foundMenu) {
                  handleUpdateFoodName(foundMenu.name, foundMenu.price);
                } else if (id.startsWith('preset_')) {
                  const presetName = id.replace('preset_', '');
                  handleUpdateFoodName(presetName);
                }
              }}
              className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer mb-1.5"
            >
              <option value="">-- Choose from Menu or Kitchen Presets --</option>
              {menuItems.length > 0 && (
                <optgroup label="📋 Live Truck Menu Items">
                  {menuItems.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.price ? `($${m.price.toFixed(2)})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="👨‍🍳 Kitchen Prep Presets">
                {QUICK_PREP_PRESETS.map(p => (
                  <option key={p} value={`preset_${p}`}>
                    {p}
                  </option>
                ))}
              </optgroup>
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={foodName}
                onChange={e => handleUpdateFoodName(e.target.value)}
                placeholder="Or custom item name..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white font-bold text-xs focus:outline-none focus:border-amber-500"
              />
              <div className="relative w-24 shrink-0">
                <span className="absolute left-2.5 top-1.5 text-slate-500 text-xs font-mono">$</span>
                <input
                  type="number"
                  step="0.01"
                  value={price || ''}
                  onChange={e => {
                    setPrice(Number(e.target.value));
                    markAsChanged();
                  }}
                  placeholder="0.00"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-6 pr-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* 2. AWESOME PREP DATE POPUP (2.5 COLS) */}
          <div className="lg:col-span-2 space-y-1">
            <AwesomeDatePopup
              label="Prep Date"
              value={prepDate}
              onChange={newD => {
                setPrepDate(newD);
                markAsChanged();
              }}
              mode="prep"
              accentColor="sky"
            />
          </div>

          {/* 3. AWESOME EXPIRATION DATE POPUP (2.5 COLS) */}
          <div className="lg:col-span-2 space-y-1">
            <AwesomeDatePopup
              label="Expiration Date"
              value={expDate}
              onChange={newD => {
                setExpDate(newD);
                markAsChanged();
              }}
              mode="exp"
              baseDate={prepDate}
              accentColor="rose"
            />
          </div>

          {/* 4. STORAGE TEMP LOG (HOT & COLD HOLD PRESETS) (2.5 COLS) */}
          <div className="lg:col-span-3 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label className="text-slate-400 font-bold flex items-center space-x-1">
                <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                <span>Storage Temp:</span>
              </label>
              <span className="text-[10px] text-amber-400 font-mono">
                {tempLog.includes('135') || tempLog.includes('140') || tempLog.includes('150') || tempLog.includes('165') || tempLog.includes('180') ? '🔥 Hot Hold' : '❄️ Cold Hold'}
              </span>
            </div>

            <div className="space-y-1.5">
              <select
                value={isCustomTemp ? '__custom__' : tempLog}
                onChange={e => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setIsCustomTemp(true);
                  } else {
                    setIsCustomTemp(false);
                    setTempLog(val);
                    markAsChanged();
                  }
                }}
                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="">-- Choose Storage Temp Preset --</option>
                {STORAGE_TEMP_PRESETS.map(grp => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.options.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="__custom__">✏️ Custom Temperature Input...</option>
              </select>

              {isCustomTemp && (
                <input
                  type="text"
                  value={tempLog}
                  onChange={e => {
                    setTempLog(e.target.value);
                    markAsChanged();
                  }}
                  placeholder="e.g. 39°F (Walk-in Cooler)"
                  className="w-full bg-slate-950 border border-amber-500/50 rounded-xl px-2.5 py-1 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                  autoFocus
                />
              )}
            </div>
          </div>

          {/* 5. STAFF INITIALS (1 COL) */}
          <div className="lg:col-span-1 space-y-1">
            <label className="text-slate-400 font-bold block text-[11px]">Staff:</label>
            <input
              type="text"
              maxLength={4}
              value={employeeInitials}
              onChange={e => {
                setEmployeeInitials(e.target.value.toUpperCase());
                markAsChanged();
              }}
              placeholder="JS"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-1.5 text-white font-mono font-bold text-xs text-center focus:outline-none focus:border-amber-500"
            />
          </div>

        </div>
      </div>

      {/* --------------------------------------------------------------------- */}
      {/* 2. MAIN WORKSPACE: CANVAS (LEFT/TOP) & INSPECTOR (RIGHT/BOTTOM)       */}
      {/* --------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* LEFT COLUMN: INTERACTIVE CANVAS & TOOLBAR (8 COLS) */}
        <div className="lg:col-span-8 space-y-4">
          
          {/* Quick Add Elements Toolbar */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-3 shadow-xl flex flex-wrap items-center justify-between gap-2 text-white">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black uppercase text-slate-400 px-2">Add to Label:</span>

              <button
                type="button"
                onClick={handleAddTextBox}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Type className="w-3.5 h-3.5 text-amber-400" />
                <span>Text Box</span>
              </button>

              <button
                type="button"
                onClick={handleAddLogoElement}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>Truck Logo</span>
              </button>

              <button
                type="button"
                onClick={handleAddQrElement}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-sky-400" />
                <span>QR Code</span>
              </button>

              {/* Shapes Dropdown Menu */}
              <div className="relative group">
                <button
                  type="button"
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 text-orange-400" />
                  <span>Shapes</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                <div className="absolute left-0 top-full mt-1.5 w-52 bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl p-2 z-50 hidden group-hover:block animate-fade-in">
                  <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Insert Vector Shape</div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => handleAddShape('rectangle')}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900 text-xs flex items-center space-x-2 transition cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 text-slate-300" />
                      <span className="font-bold text-slate-200">Rectangle / Box</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddShape('rounded_rect')}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900 text-xs flex items-center space-x-2 transition cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span className="font-bold text-slate-200">Rounded Card / Tag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddShape('divider')}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900 text-xs flex items-center space-x-2 transition cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5 text-sky-400" />
                      <span className="font-bold text-slate-200">Divider Accent Line</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddShape('circle')}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900 text-xs flex items-center space-x-2 transition cursor-pointer"
                    >
                      <Circle className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-bold text-slate-200">Circle / Dot Accent</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Badges Dropdown */}
              <div className="relative group">
                <button
                  type="button"
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                  <span>Safety Badge</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                <div className="absolute left-0 top-full mt-1.5 w-56 bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl p-2 z-50 hidden group-hover:block animate-fade-in">
                  <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Select Badge to Add</div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {SAFETY_BADGES.map(b => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleAddBadgeElement(b)}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900 text-xs flex items-center justify-between transition cursor-pointer"
                      >
                        <span className="font-bold text-slate-200">{b.label}</span>
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-black"
                          style={{ color: b.color, backgroundColor: b.bg }}
                        >
                          {b.text}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Canvas Zoom Selector */}
            <div className="flex items-center space-x-1 bg-slate-950 border border-slate-800 rounded-xl px-2 py-1 text-xs">
              <span className="text-[10px] font-bold text-slate-400 mr-1">Zoom:</span>
              {[75, 100, 125, 150].map(z => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomLevel(z)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition cursor-pointer ${
                    zoomLevel === z ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {z}%
                </button>
              ))}
            </div>
          </div>

          {/* QUICK TOKEN INSERTERS BAR (MOVED ABOVE LABEL LIVE PREVIEW) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center gap-2 text-white shadow-lg">
            <span className="text-[11px] font-black uppercase text-slate-400">Insert Dynamic Token:</span>
            {[
              { label: 'Food Name', token: '{{food_name}}' },
              { label: 'Prep Date', token: '{{prep_date}}' },
              { label: 'Exp Date', token: '{{exp_date}}' },
              { label: 'Initials', token: '{{initials}}' },
              { label: 'Temp Log', token: '{{temp}}' },
              { label: 'Price', token: '{{price}}' },
              { label: 'Truck Name', token: '{{truck_name}}' },
            ].map(t => (
              <button
                key={t.token}
                type="button"
                onClick={() => {
                  if (selectedElement && selectedElement.type === 'text') {
                    updateSelectedElement({
                      text: `${selectedElement.text || ''} ${t.token}`
                    });
                  } else {
                    handleAddTextBox();
                  }
                }}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 text-amber-300 border border-slate-800 rounded-lg text-xs font-mono font-bold transition cursor-pointer"
              >
                + {t.label}
              </button>
            ))}
          </div>

          {/* CHARACTER LIMIT POPUP WARNING BANNER */}
          {exceededElements.length > 0 && (
            <div className="bg-amber-500/15 border border-amber-500/40 rounded-2xl p-3 text-amber-300 text-xs flex items-start space-x-2.5 animate-fade-in shadow-lg">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <div className="font-black text-amber-200">
                  ⚠️ Character Limit Warning ({exceededElements.length} {exceededElements.length === 1 ? 'Box' : 'Boxes'} Exceeded)
                </div>
                <p className="text-[11px] text-amber-300/90 leading-relaxed">
                  The following text boxes exceed character capacity for their size. Shorten text or increase box width to prevent truncation on Avery 5160 print:
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {exceededElements.map(el => {
                    const stats = getElementCharStats(el);
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => {
                          setSelectedElementId(el.id);
                          setInspectorTab('properties');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-[10px] font-mono text-amber-200 cursor-pointer transition flex items-center space-x-1"
                      >
                        <span className="font-bold">{el.text?.substring(0, 14) || el.id}</span>
                        <span className="text-rose-300 font-black">({stats.current}/{stats.max} chars)</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* INTERACTIVE WYSIWYG CANVAS DISPLAY AREA */}
          <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col items-center justify-center overflow-x-auto min-h-[340px] relative select-none">
            
            {/* Aspect Ratio Note */}
            <div className="text-[11px] font-mono text-slate-500 mb-3 flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Avery 5160 Physical Dimension: 2.625" × 1.000" (Exact 2.625:1 Aspect Ratio)</span>
            </div>

            {/* Scaled Canvas Container */}
            <div
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: 'center center',
                transition: 'transform 0.15s ease-out'
              }}
              className="relative my-4"
            >
              {/* Actual Printable Label Boundary */}
              <div
                ref={canvasRef}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onClick={() => setSelectedElementId(null)}
                style={{
                  width: `${CANVAS_WIDTH_PX}px`,
                  height: `${CANVAS_HEIGHT_PX}px`,
                  backgroundColor: '#ffffff'
                }}
                className="relative rounded-lg shadow-2xl border-2 border-slate-300 overflow-hidden cursor-crosshair"
              >
                {/* Print Safe-Zone Border (0.0625" margin preview) */}
                <div
                  data-capture-ignore="true"
                  className="absolute inset-2 border border-dashed border-slate-300 pointer-events-none rounded"
                  title="Print Safe Margin"
                />

                {/* Magnetic Snap Guidelines */}
                {snapGuides.verticalCenter && (
                  <div data-capture-ignore="true" className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-amber-500 z-50 pointer-events-none shadow-sm snap-guide" />
                )}
                {snapGuides.horizontalCenter && (
                  <div data-capture-ignore="true" className="absolute left-0 right-0 top-1/2 h-0.5 bg-amber-500 z-50 pointer-events-none shadow-sm snap-guide" />
                )}
                {snapGuides.leftMargin && (
                  <div data-capture-ignore="true" className="absolute top-0 bottom-0 left-4 w-0.5 bg-sky-500 z-50 pointer-events-none shadow-sm snap-guide" />
                )}

                {/* Render Canvas Elements */}
                {elements.map(el => {
                  const isSelected = el.id === selectedElementId;
                  const bgVal = el.backgroundColor || el.bgColor;

                  // If element is hidden and not actively selected in inspector, hide it from canvas
                  if (el.hidden && !isSelected) return null;

                  return (
                    <div
                      key={el.id}
                      onPointerDown={e => handlePointerDown(e, el.id)}
                      onClick={e => {
                        e.stopPropagation();
                        setSelectedElementId(el.id);
                      }}
                      style={{
                        position: 'absolute',
                        left: `${el.x}px`,
                        top: `${el.y}px`,
                        width: `${el.width}px`,
                        height: `${el.height}px`,
                        zIndex: el.zIndex || 1,
                        backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : undefined,
                        cursor: el.locked ? 'default' : isDragging ? 'grabbing' : 'grab',
                        opacity: el.hidden ? 0.4 : 1
                      }}
                      className={`group transition-shadow select-none ${
                        isSelected
                          ? 'ring-2 ring-amber-500 ring-offset-1 rounded-sm shadow-md'
                          : 'hover:ring-1 hover:ring-slate-400'
                      }`}
                    >
                      {/* Lock & Hidden Visual Badges */}
                      {el.locked && (
                        <div data-capture-ignore="true" className="absolute top-0.5 right-0.5 bg-slate-900/90 text-amber-400 p-0.5 rounded shadow pointer-events-none z-30" title="Locked element">
                          <Lock className="w-2.5 h-2.5" />
                        </div>
                      )}
                      {el.hidden && (
                        <div data-capture-ignore="true" className="absolute top-0.5 left-0.5 bg-rose-950/90 text-rose-300 px-1 py-0.2 rounded text-[9px] font-mono shadow pointer-events-none z-30">
                          HIDDEN
                        </div>
                      )}

                      {/* 1. TEXT BOX & DATE BANNER */}
                      {(el.type === 'text' || el.type === 'date_banner') && (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            fontFamily: el.fontFamily ? `"${el.fontFamily}", sans-serif` : 'sans-serif',
                            fontSize: `${el.fontSizePt || Math.round((el.fontSize || 14) * 0.72)}pt`,
                            fontWeight: el.fontWeight || 'bold',
                            color: el.color || '#0f172a',
                            display: 'flex',
                            alignItems: 'center',
                            padding: '2px 4px',
                            overflow: 'hidden',
                            wordBreak: 'break-word',
                            lineHeight: 1.2,
                            borderRadius: `${el.borderRadius || 0}px`,
                            border: el.borderWidth ? `${el.borderWidth}px ${el.borderStyle || 'solid'} ${el.borderColor || '#0f172a'}` : undefined
                          }}
                        >
                          {renderTextContent(el.text)}
                        </div>
                      )}

                      {/* 2. TRUCK LOGO / IMAGE ELEMENT */}
                      {el.type === 'image' && (
                        <div className="w-full h-full flex items-center justify-center p-1 bg-white/80 rounded overflow-hidden">
                          {activeLogoUrl ? (
                            <img
                              src={activeLogoUrl}
                              alt="Truck Logo"
                              className="max-w-full max-h-full object-contain pointer-events-none"
                            />
                          ) : (
                            <div className="w-full h-full border border-dashed border-slate-400 flex flex-col items-center justify-center text-[10px] text-slate-500 font-bold bg-slate-50">
                              <ImageIcon className="w-4 h-4 text-slate-400 mb-0.5" />
                              <span>LOGO</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 3. DYNAMIC QR CODE ELEMENT */}
                      {el.type === 'qr' && (
                        <div className="w-full h-full p-1 bg-white rounded flex items-center justify-center overflow-hidden">
                          {qrPreviewDataUrl ? (
                            <img
                              src={qrPreviewDataUrl}
                              alt="QR Code"
                              className="w-full h-full object-contain pointer-events-none"
                            />
                          ) : (
                            <div className="w-full h-full border border-slate-300 flex items-center justify-center text-[9px] text-slate-400 font-bold">
                              QR
                            </div>
                          )}
                        </div>
                      )}

                      {/* 4. FOOD SAFETY BADGE ELEMENT */}
                      {el.type === 'badge' && (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            color: el.color || '#047857',
                            backgroundColor: bgVal || '#ecfdf5',
                            fontSize: `${el.fontSizePt || Math.round((el.fontSize || 12) * 0.72)}pt`,
                            fontWeight: el.fontWeight || 'bold',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '4px',
                            border: `1px solid ${el.color || '#047857'}`
                          }}
                        >
                          {el.text}
                        </div>
                      )}

                      {/* 5. SHAPES (RECTANGLE, ROUNDED BOX, CIRCLE, LINE/DIVIDER) */}
                      {el.type === 'shape' && (
                        <div className="w-full h-full relative overflow-hidden flex items-center justify-center pointer-events-none">
                          {el.shapeType === 'line' || el.shapeType === 'divider' ? (
                            <div
                              style={{
                                width: '100%',
                                height: `${el.borderWidth || 2}px`,
                                backgroundColor: el.borderColor || el.color || '#0f172a'
                              }}
                            />
                          ) : el.shapeType === 'circle' ? (
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                borderRadius: '50%',
                                backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                borderRadius: `${el.shapeType === 'rounded_rect' ? (el.borderRadius ?? 8) : (el.borderRadius ?? 0)}px`,
                                backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                              }}
                            />
                          )}
                        </div>
                      )}

                      {/* Selected Element Handles: Drag & Resize (Suppressed when locked) */}
                      {isSelected && (
                        <>
                          {!el.locked && (
                            <div
                              onPointerDown={e => handleResizeStart(e, el)}
                              onPointerMove={handleResizeMove}
                              onPointerUp={e => {
                                setIsResizing(false);
                                markAsChanged();
                              }}
                              className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-amber-500 border border-white rounded-full cursor-se-resize shadow-md z-30"
                              title="Drag to resize box"
                            />
                          )}

                          <div
                            className="absolute -top-7 left-0 flex items-center space-x-1 bg-slate-900 border border-slate-800 text-white px-2 py-0.5 rounded-md shadow-lg text-[10px] font-mono z-40"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleDuplicateElement(el.id)}
                              className="hover:text-amber-400 p-0.5 transition cursor-pointer"
                              title="Duplicate Element"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBringForward(el.id)}
                              className="hover:text-amber-400 p-0.5 transition cursor-pointer"
                              title="Bring Forward"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendBackward(el.id)}
                              className="hover:text-amber-400 p-0.5 transition cursor-pointer"
                              title="Send Backward"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLock(el.id)}
                              className={`p-0.5 transition cursor-pointer ${el.locked ? 'text-amber-400' : 'hover:text-amber-400'}`}
                              title={el.locked ? 'Unlock' : 'Lock'}
                            >
                              {el.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteElement(el.id)}
                              className="text-rose-400 hover:text-rose-300 p-0.5 transition cursor-pointer"
                              title="Delete Element"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-[10px] text-slate-500 mt-2">
              Tip: Click any element to drag, edit typography in points (pt), change colors, or scale dimensions.
            </p>
          </div>

        </div>

        {/* RIGHT COLUMN: ELEMENT INSPECTOR & AWESOME DATA INPUTS (4 COLS) */}
        <div className="lg:col-span-4 space-y-4">

          {/* INSPECTOR & LAYERS CARD */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl text-white space-y-4">
            
            {/* TAB SELECTOR: PROPERTIES VS LAYERS */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setInspectorTab('properties')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                    inspectorTab === 'properties'
                      ? 'bg-amber-500 text-slate-950 shadow-sm font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Properties</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('layers')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                    inspectorTab === 'layers'
                      ? 'bg-amber-500 text-slate-950 shadow-sm font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Layers</span>
                  <span className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    inspectorTab === 'layers' ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {elements.length}
                  </span>
                </button>
              </div>

              {selectedElement && inspectorTab === 'properties' && (
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-amber-400 border border-slate-700">
                  {selectedElement.type.toUpperCase()}
                </span>
              )}
            </div>

            {/* TAB 1: PROPERTIES PANEL */}
            {inspectorTab === 'properties' && (
              selectedElement ? (
                <div className="space-y-4 text-xs">

                  {/* 1. TEXT CONTENT (FOR TEXT & DATE BANNERS) */}
                  {(selectedElement.type === 'text' || selectedElement.type === 'date_banner') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label className="text-slate-400 font-bold">Text Content:</label>
                        {(() => {
                          const stats = getElementCharStats(selectedElement);
                          return (
                            <span className={`font-mono text-[10px] font-bold ${
                              stats.isExceeded ? 'text-rose-400' : 'text-slate-400'
                            }`}>
                              {stats.current}/{stats.max} chars
                            </span>
                          );
                        })()}
                      </div>
                      <textarea
                        rows={2}
                        value={selectedElement.text || ''}
                        onChange={e => updateSelectedElement({ text: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  {/* 2. GOOGLE FONTS SELECTOR */}
                  {(selectedElement.type === 'text' || selectedElement.type === 'date_banner') && (
                    <div className="space-y-1.5">
                      <label className="text-slate-400 font-bold block text-[11px]">
                        Google Font Family:
                      </label>
                      <select
                        value={selectedElement.fontFamily || 'Inter'}
                        onChange={e => {
                          updateSelectedElement({ fontFamily: e.target.value });
                          const match = CURATED_GOOGLE_FONTS.find(f => f.name === e.target.value);
                          if (match) googleFontManager.loadFont(match.id);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        {CURATED_GOOGLE_FONTS.map(f => (
                          <option key={f.id} value={f.name}>
                            {f.name} ({f.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* 3. FONT SIZE IN POINTS (PT) & WEIGHT */}
                  {(selectedElement.type === 'text' || selectedElement.type === 'date_banner' || selectedElement.type === 'badge') && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <label className="text-slate-400 font-bold">Font Size (pt):</label>
                          <div className="flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => {
                                const cur = selectedElement.fontSizePt || Math.round((selectedElement.fontSize || 14) * 0.72);
                                const next = Math.max(6, cur - 1);
                                updateSelectedElement({ fontSizePt: next, fontSize: Math.round(next / 0.72) });
                              }}
                              className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-[10px] cursor-pointer"
                              title="Decrease font size by 1pt"
                            >
                              -
                            </button>
                            <span className="font-mono text-xs font-bold text-amber-400 px-0.5">
                              {selectedElement.fontSizePt || Math.round((selectedElement.fontSize || 14) * 0.72)} pt
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = selectedElement.fontSizePt || Math.round((selectedElement.fontSize || 14) * 0.72);
                                const next = Math.min(36, cur + 1);
                                updateSelectedElement({ fontSizePt: next, fontSize: Math.round(next / 0.72) });
                              }}
                              className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-[10px] cursor-pointer"
                              title="Increase font size by 1pt"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={6}
                          max={36}
                          value={selectedElement.fontSizePt || Math.round((selectedElement.fontSize || 14) * 0.72)}
                          onChange={e => {
                            const pt = Number(e.target.value);
                            updateSelectedElement({
                              fontSizePt: pt,
                              fontSize: Math.round(pt / 0.72)
                            });
                          }}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {[8, 10, 12, 14, 16, 18, 24].map(pt => (
                            <button
                              key={pt}
                              type="button"
                              onClick={() => updateSelectedElement({
                                fontSizePt: pt,
                                fontSize: Math.round(pt / 0.72)
                              })}
                              className={`px-1.5 py-0.5 text-[10px] font-mono rounded transition cursor-pointer ${
                                (selectedElement.fontSizePt || Math.round((selectedElement.fontSize || 14) * 0.72)) === pt
                                  ? 'bg-amber-500 text-slate-950 font-black'
                                  : 'bg-slate-950 text-slate-400 hover:text-white'
                              }`}
                            >
                              {pt}pt
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block text-[11px] mb-1">Weight:</label>
                        <select
                          value={selectedElement.fontWeight || 'bold'}
                          onChange={e => updateSelectedElement({ fontWeight: e.target.value as any })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-white font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
                        >
                          <option value="normal">Normal</option>
                          <option value="bold">Bold</option>
                          <option value="black">Ultra Black</option>
                        </select>

                        {/* Quick Lock & Hide Toggles */}
                        <div className="flex items-center space-x-1.5 mt-2 pt-2 border-t border-slate-800">
                          <button
                            type="button"
                            onClick={() => updateSelectedElement({ locked: !selectedElement.locked })}
                            className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition flex items-center justify-center space-x-1 cursor-pointer ${
                              selectedElement.locked
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                            }`}
                            title={selectedElement.locked ? 'Unlock Element' : 'Lock Element'}
                          >
                            {selectedElement.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                            <span>{selectedElement.locked ? 'Locked' : 'Unlocked'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSelectedElement({ hidden: !selectedElement.hidden })}
                            className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition flex items-center justify-center space-x-1 cursor-pointer ${
                              selectedElement.hidden
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                            }`}
                            title={selectedElement.hidden ? 'Show Element' : 'Hide Element'}
                          >
                            {selectedElement.hidden ? <EyeOff className="w-3 h-3 text-rose-400" /> : <Eye className="w-3 h-3" />}
                            <span>{selectedElement.hidden ? 'Hidden' : 'Visible'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3.5 PER-BOX CHARACTER LIMIT & LIVE WARNING */}
                  {(selectedElement.type === 'text' || selectedElement.type === 'date_banner') && (() => {
                    const stats = getElementCharStats(selectedElement);
                    return (
                      <div className="space-y-1.5 p-2.5 bg-slate-950/80 border border-slate-800 rounded-2xl">
                        <div className="flex items-center justify-between text-[11px]">
                          <label className="text-slate-400 font-bold">Box Character Limit:</label>
                          <div className="flex items-center space-x-1">
                            <span className={`font-mono text-xs font-bold ${
                              stats.isExceeded ? 'text-rose-400' : stats.current > stats.max * 0.8 ? 'text-amber-400' : 'text-emerald-400'
                            }`}>
                              {stats.current} / {stats.max}
                            </span>
                            <span className="text-[10px] text-slate-500">chars</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={5}
                            max={80}
                            value={selectedElement.maxChars || 22}
                            onChange={e => updateSelectedElement({ maxChars: Math.max(5, Number(e.target.value)) })}
                            className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                          />
                          <div className="flex-1">
                            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                style={{ width: `${Math.min(100, (stats.current / stats.max) * 100)}%` }}
                                className={`h-full transition-all ${
                                  stats.isExceeded ? 'bg-rose-500' : stats.current > stats.max * 0.8 ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                              />
                            </div>
                          </div>
                        </div>

                        {stats.isExceeded && (
                          <div className="text-[10px] text-rose-400 font-bold flex items-center space-x-1 pt-0.5 animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                            <span>Capacity exceeded by {stats.current - stats.max} characters!</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* 4. TEXT COLOR PALETTE */}
                {(selectedElement.type === 'text' || selectedElement.type === 'date_banner' || selectedElement.type === 'badge') && (
                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-bold block text-[11px]">Text Color:</label>
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {COLOR_PALETTE.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateSelectedElement({ color: c })}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-md border border-slate-700 transition cursor-pointer ${
                            selectedElement.color === c ? 'ring-2 ring-amber-400 scale-110' : ''
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={selectedElement.color || '#0f172a'}
                        onChange={e => updateSelectedElement({ color: e.target.value })}
                        className="w-5 h-5 rounded border border-slate-700 cursor-pointer bg-transparent"
                        title="Custom Color Picker"
                      />
                    </div>
                  </div>
                )}

                {/* 5. BACKGROUND COLOR PALETTE */}
                <div className="space-y-1.5">
                  <label className="text-slate-400 font-bold block text-[11px]">Fill / Background Color:</label>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {BG_PALETTE.map(b => (
                      <button
                        key={b.val}
                        type="button"
                        onClick={() => updateSelectedElement({ backgroundColor: b.val, bgColor: b.val })}
                        style={{ backgroundColor: b.val === 'transparent' ? '#1e293b' : b.val }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border border-slate-700 transition cursor-pointer ${
                          (selectedElement.backgroundColor === b.val || selectedElement.bgColor === b.val)
                            ? 'ring-2 ring-amber-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                    <input
                      type="color"
                      value={selectedElement.backgroundColor || selectedElement.bgColor || '#ffffff'}
                      onChange={e => updateSelectedElement({ backgroundColor: e.target.value, bgColor: e.target.value })}
                      className="w-5 h-5 rounded border border-slate-700 cursor-pointer bg-transparent"
                      title="Custom Fill Color"
                    />
                  </div>
                </div>

                {/* 6. SHAPE SPECIFIC CONTROLS */}
                {selectedElement.type === 'shape' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <div>
                      <label className="text-slate-400 font-bold block text-[11px] mb-1">Shape Type:</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'rectangle', label: 'Box / Rect' },
                          { id: 'rounded_rect', label: 'Rounded Card' },
                          { id: 'divider', label: 'Divider Line' },
                          { id: 'circle', label: 'Circle / Oval' },
                        ].map(st => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => updateSelectedElement({ shapeType: st.id as any })}
                            className={`px-2 py-1.5 rounded-xl text-xs font-bold border transition ${
                              selectedElement.shapeType === st.id
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-400 font-bold block text-[10px]">Border Width:</label>
                        <select
                          value={selectedElement.borderWidth !== undefined ? selectedElement.borderWidth : 2}
                          onChange={e => updateSelectedElement({ borderWidth: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-1 text-white text-xs"
                        >
                          <option value="0">None (0px)</option>
                          <option value="1">Thin (1px)</option>
                          <option value="2">Medium (2px)</option>
                          <option value="3">Thick (3px)</option>
                          <option value="4">Heavy (4px)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block text-[10px]">Stroke Color:</label>
                        <div className="flex items-center space-x-1.5 mt-1">
                          <input
                            type="color"
                            value={selectedElement.borderColor || '#0f172a'}
                            onChange={e => updateSelectedElement({ borderColor: e.target.value })}
                            className="w-6 h-6 rounded border border-slate-700 cursor-pointer bg-transparent"
                          />
                          <span className="font-mono text-[10px] text-slate-400 uppercase">
                            {selectedElement.borderColor || '#0F172A'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {selectedElement.shapeType === 'rounded_rect' && (
                      <div>
                        <label className="text-slate-400 font-bold block text-[10px]">
                          Corner Radius: {selectedElement.borderRadius || 8}px
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={24}
                          value={selectedElement.borderRadius || 8}
                          onChange={e => updateSelectedElement({ borderRadius: Number(e.target.value) })}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 7. IMAGE / LOGO UPLOAD & FIT */}
                {selectedElement.type === 'image' && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <label className="text-slate-400 font-bold block text-[11px]">Truck Logo Source:</label>
                    <div className="flex items-center space-x-2">
                      <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-amber-400" />
                        <span>Upload Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                      {activeLogoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLogoUrl('');
                            updateSelectedElement({ imageUrl: '' });
                          }}
                          className="px-2 py-1 bg-slate-950 hover:bg-rose-500/20 text-rose-300 rounded-lg text-[10px] border border-slate-800"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 8. QR CODE LINK */}
                {selectedElement.type === 'qr' && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <label className="text-slate-400 font-bold block text-[11px]">QR Destination Link:</label>
                    <input
                      type="text"
                      value={qrTargetUrl}
                      onChange={e => {
                        const rawVal = e.target.value;
                        setQrTargetUrl(rawVal);
                        const safeVal = sanitizePublicQrUrl(rawVal, `${window.location.origin}/trucks/${truck.id}`).url;
                        updateSelectedElement({ qrUrl: safeVal });
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                    />
                    {getProtectedQrUrlError(qrTargetUrl) && (
                      <p className="text-[10px] text-rose-400 font-semibold">
                        {getProtectedQrUrlError(qrTargetUrl)} Label QR will use your public truck page.
                      </p>
                    )}
                  </div>
                )}

                {/* 9. BOX DIMENSIONS & POSITION */}
                <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400">
                  <div>W: {Math.round(selectedElement.width)}px</div>
                  <div>H: {Math.round(selectedElement.height)}px</div>
                  <div>X: {Math.round(selectedElement.x)}px</div>
                  <div>Y: {Math.round(selectedElement.y)}px</div>
                </div>

                {/* DELETE BUTTON */}
                <button
                  type="button"
                  onClick={() => handleDeleteElement(selectedElement.id)}
                  className="w-full py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Element</span>
                </button>

                </div>
              ) : (
                <div className="p-8 text-center space-y-3">
                  <Move className="w-8 h-8 text-slate-600 mx-auto animate-bounce" />
                  <p className="text-slate-300 font-bold text-xs">No Element Selected</p>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Click any element on the label canvas to customize its typography in points (pt), character limit, and colors, or switch to the <strong>Layers</strong> tab to manage the stack.
                  </p>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('layers')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold border border-slate-700 transition inline-flex items-center space-x-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>View Layers Stack ({elements.length})</span>
                  </button>
                </div>
              )
            )}

            {/* TAB 2: LAYERS PANEL (FULL CONTROLS WITH REORDER, VISIBILITY, LOCK & DELETE) */}
            {inspectorTab === 'layers' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 border-b border-slate-800/80 pb-2">
                  <span>Stack Order (Top to Bottom):</span>
                  <span className="font-mono text-amber-400 font-bold">{elements.length} Elements</span>
                </div>

                <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                  {[...elements]
                    .sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0))
                    .map((el, index) => {
                      const isSelected = el.id === selectedElementId;
                      const charStats = getElementCharStats(el);
                      const isDeleteConfirming = layerDeleteConfirmId === el.id;

                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedElementId(el.id)}
                          className={`p-2.5 rounded-2xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-amber-500/15 border-amber-500/50 shadow-md ring-1 ring-amber-500/30'
                              : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                          } ${el.hidden ? 'opacity-50' : ''}`}
                        >
                          {/* Left: Type Icon + Name/Snippet */}
                          <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                            <span className="font-mono text-[10px] text-slate-600 w-4 shrink-0 text-center">
                              #{elements.length - index}
                            </span>

                            <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
                              {el.type === 'text' && <Type className="w-3.5 h-3.5 text-amber-400" />}
                              {el.type === 'date_banner' && <Calendar className="w-3.5 h-3.5 text-rose-400" />}
                              {el.type === 'image' && <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />}
                              {el.type === 'qr' && <QrCode className="w-3.5 h-3.5 text-sky-400" />}
                              {el.type === 'badge' && <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />}
                              {el.type === 'shape' && <Square className="w-3.5 h-3.5 text-orange-400" />}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center space-x-1.5">
                                <span className={`text-xs font-bold truncate block ${
                                  isSelected ? 'text-amber-200' : 'text-slate-200'
                                }`}>
                                  {el.text || (el.type === 'image' ? 'Truck Logo' : el.type === 'qr' ? 'QR Code' : el.shapeType || el.type)}
                                </span>
                                {el.fontSizePt && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-slate-800 text-slate-400 shrink-0">
                                    {el.fontSizePt}pt
                                  </span>
                                )}
                              </div>
                              {charStats.isExceeded && (
                                <span className="text-[10px] text-rose-400 font-bold flex items-center space-x-1">
                                  <span>⚠ Over limit ({charStats.current}/{charStats.max})</span>
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right: Controls Strip (Reorder Up/Down, Visibility, Lock, Delete) */}
                          <div
                            className="flex items-center space-x-1 shrink-0"
                            onClick={e => e.stopPropagation()}
                          >
                            {/* Reorder Up (Move forward in z-index) */}
                            <button
                              type="button"
                              onClick={() => handleBringForward(el.id)}
                              disabled={index === 0}
                              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                              title="Move Layer Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>

                            {/* Reorder Down (Move backward in z-index) */}
                            <button
                              type="button"
                              onClick={() => handleSendBackward(el.id)}
                              disabled={index === elements.length - 1}
                              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                              title="Move Layer Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            {/* Visibility Toggle */}
                            <button
                              type="button"
                              onClick={() => handleToggleVisibility(el.id)}
                              className={`p-1 rounded-lg transition cursor-pointer ${
                                el.hidden
                                  ? 'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
                                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
                              }`}
                              title={el.hidden ? 'Show Layer' : 'Hide Layer'}
                            >
                              {el.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>

                            {/* Lock Toggle */}
                            <button
                              type="button"
                              onClick={() => handleToggleLock(el.id)}
                              className={`p-1 rounded-lg transition cursor-pointer ${
                                el.locked
                                  ? 'text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
                                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
                              }`}
                              title={el.locked ? 'Unlock Layer' : 'Lock Layer'}
                            >
                              {el.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>

                            {/* Delete Button (with Two-Step Confirmation) */}
                            {isDeleteConfirming ? (
                              <div className="flex items-center space-x-1 pl-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteElement(el.id)}
                                  className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold hover:bg-rose-600 cursor-pointer"
                                  title="Confirm Delete"
                                >
                                  Delete?
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLayerDeleteConfirmId(null)}
                                  className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setLayerDeleteConfirmId(el.id)}
                                className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                title="Delete Layer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Layers Footer Shortcuts */}
                {selectedElement && (
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleBringToFront(selectedElement.id)}
                      className="flex-1 py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-xl text-[11px] font-bold border border-slate-800 transition cursor-pointer"
                    >
                      Bring to Front
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendToBack(selectedElement.id)}
                      className="flex-1 py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-xl text-[11px] font-bold border border-slate-800 transition cursor-pointer"
                    >
                      Send to Back
                    </button>
                  </div>
                )}
              </div>
            )}

          </div>

        </div>

      </div>

      {/* --------------------------------------------------------------------- */}
      {/* 3. DEFAULT TEMPLATES SELECTION MODAL                                  */}
      {/* --------------------------------------------------------------------- */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-3xl shadow-2xl p-6 text-white space-y-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-2xl">
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Default Label Designer Templates</h3>
                  <p className="text-xs text-slate-400">
                    Choose a commercial kitchen layout for Avery 5160 labels.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto p-1">
              {DEFAULT_DESIGNER_TEMPLATES.map(tpl => (
                <div
                  key={tpl.id}
                  onClick={() => handleApplyPreset(tpl)}
                  className="bg-slate-950 border border-slate-800 hover:border-amber-500/60 rounded-2xl p-4 transition cursor-pointer flex flex-col justify-between space-y-3 group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        {tpl.category.toUpperCase()}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">Avery 5160</span>
                    </div>
                    <h4 className="font-bold text-sm text-white group-hover:text-amber-400 transition">
                      {tpl.name}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-900 flex items-center justify-between">
                    <span className="text-[10px] font-mono text-slate-500">
                      Sample: {tpl.foodName}
                    </span>
                    <span className="text-xs font-bold text-amber-400 group-hover:underline flex items-center space-x-1">
                      <span>Apply Preset</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 4. AVERY 5160 30-UP SHEET PRINT & PARTIAL SHEET SELECTION MODAL       */}
      {/* --------------------------------------------------------------------- */}
      {showSheetModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl p-6 text-white space-y-5 max-h-[92vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-2xl">
                  <Printer className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-lg font-black text-white">
                      Avery 5160 30-Up Sheet Preview & Printer
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Live Synced</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Standard 8.5" × 11" US Letter Sheet (3 columns × 10 rows · 1" × 2.625" labels).
                  </p>
                </div>
              </div>

              {/* View Switcher: 30-Up Sheet vs Magnified Single Label */}
              <div className="flex items-center space-x-2">
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setSheetViewMode('sheet')}
                    className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer flex items-center space-x-1 ${
                      sheetViewMode === 'sheet'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>30-Up Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetViewMode('magnified')}
                    className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer flex items-center space-x-1 ${
                      sheetViewMode === 'magnified'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>100% Magnifier</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSheetModal(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Partial Sheet Controls Bar */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-300">
                  Labels to Print: {selectedSheetSlots.size} of 30
                </span>
                <span className="text-slate-600">|</span>
                
                <button
                  type="button"
                  onClick={selectAllSlots}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-md font-bold cursor-pointer border border-slate-800"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={clearAllSlots}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-md cursor-pointer border border-slate-800"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={selectTopHalf}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-md cursor-pointer border border-slate-800"
                >
                  Top 15
                </button>
                <button
                  type="button"
                  onClick={selectBottomHalf}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-md cursor-pointer border border-slate-800"
                >
                  Bottom 15
                </button>
                <button
                  type="button"
                  onClick={() => selectColumn(0)}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-md cursor-pointer border border-slate-800"
                >
                  Col 1
                </button>
                <button
                  type="button"
                  onClick={() => selectColumn(1)}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-md cursor-pointer border border-slate-800"
                >
                  Col 2
                </button>
                <button
                  type="button"
                  onClick={() => selectColumn(2)}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-md cursor-pointer border border-slate-800"
                >
                  Col 3
                </button>
              </div>

              {/* High-Resolution Screen Capture Status & Render Engine Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* WYSIWYG Resolution Badge */}
                <div className="flex items-center space-x-1.5 bg-emerald-950/50 border border-emerald-500/40 rounded-xl px-2.5 py-1 text-xs shadow-xs">
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[10px] text-emerald-300 font-bold whitespace-nowrap">
                    300 DPI Screen Capture · 100% WYSIWYG
                  </span>
                </div>

                {/* PDF Engine Selector */}
                <div className="flex items-center space-x-1 bg-slate-900 border border-slate-800 rounded-xl px-2 py-1 text-xs">
                  <span className="text-[10px] text-slate-400 font-bold mr-1">PDF Engine:</span>
                  <button
                    type="button"
                    onClick={() => setPrintRenderMode('pixel_match')}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                      printRenderMode === 'pixel_match'
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="300 DPI high-definition canvas snapshot: exact pixel-for-pixel WYSIWYG match to design"
                  >
                    ★ 100% Pixel-Match
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintRenderMode('vector')}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                      printRenderMode === 'vector'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Vector
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setLiveSyncTick(t => t + 1)}
                  className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-slate-800 rounded-xl text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                  title="Force refresh live preview"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Preview</span>
                </button>
              </div>
            </div>

            {/* PREVIEW CONTAINER */}
            <div className="flex-1 overflow-y-auto p-4 bg-slate-950 border border-slate-800 rounded-2xl flex justify-center">
              
              {/* VIEW 1: 30-UP SHEET GRID */}
              {sheetViewMode === 'sheet' && (
                <div
                  ref={sheetGridRef}
                  className="w-full max-w-3xl bg-white p-5 rounded-lg shadow-xl text-slate-900 border border-slate-300 space-y-3"
                >
                  <div className="text-[10px] font-mono text-slate-400 text-center uppercase tracking-widest pb-1 border-b border-slate-200">
                    Avery 5160 (8.5" × 11" US Letter Sheet · 30 Labels · 1" × 2.625")
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: 30 }).map((_, idx) => {
                      const isEnabled = selectedSheetSlots.has(idx);

                      return (
                        <div
                          key={`slot_${idx}_${liveSyncTick}_${elements.length}_${foodName}_${prepDate}_${expDate}_${Boolean(capturedLabelUrl)}`}
                          onClick={() => toggleSheetSlot(idx)}
                          style={{ height: `${Math.round(CANVAS_HEIGHT_PX * slotScale)}px` }}
                          className={`w-full rounded-md border transition cursor-pointer select-none relative overflow-hidden ${
                            isEnabled
                              ? 'bg-white border-amber-500 shadow-xs ring-1 ring-amber-400/20 hover:border-amber-400'
                              : 'bg-slate-100 border-dashed border-slate-300 opacity-50 hover:opacity-75'
                          }`}
                        >
                          {/* 100% WYSIWYG High-Res Screen Capture Output */}
                          {capturedLabelUrl ? (
                            <img
                              src={capturedLabelUrl}
                              alt={`Label Slot ${idx + 1}`}
                              className="w-full h-full object-contain pointer-events-none select-none bg-white"
                            />
                          ) : (
                            /* Live Scaled Canvas Fallback */
                            <div
                              style={{
                                width: `${CANVAS_WIDTH_PX}px`,
                                height: `${CANVAS_HEIGHT_PX}px`,
                                transform: `scale(${slotScale})`,
                                transformOrigin: 'top left',
                                backgroundColor: '#ffffff'
                              }}
                              className="relative pointer-events-none select-none"
                            >
                              {/* Inner print margin */}
                              <div className="absolute inset-2 border border-dashed border-slate-200 pointer-events-none rounded" />

                              {/* Render live elements */}
                              {elements.map(el => {
                                const bgVal = el.backgroundColor || el.bgColor;
                                return (
                                  <div
                                    key={el.id}
                                    style={{
                                      position: 'absolute',
                                      left: `${el.x}px`,
                                      top: `${el.y}px`,
                                      width: `${el.width}px`,
                                      height: `${el.height}px`,
                                      zIndex: el.zIndex || 1,
                                      backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : undefined
                                    }}
                                  >
                                    {/* Text Box */}
                                    {(el.type === 'text' || el.type === 'date_banner') && (
                                      <div
                                        style={{
                                          width: '100%',
                                          height: '100%',
                                          fontFamily: el.fontFamily ? `"${el.fontFamily}", sans-serif` : 'sans-serif',
                                          fontSize: `${el.fontSizePt || Math.round((el.fontSize || 14) * 0.72)}pt`,
                                          fontWeight: el.fontWeight || 'bold',
                                          color: el.color || '#0f172a',
                                          display: 'flex',
                                          alignItems: 'center',
                                          padding: '2px 4px',
                                          overflow: 'hidden',
                                          wordBreak: 'break-word',
                                          lineHeight: 1.2,
                                          borderRadius: `${el.borderRadius || 0}px`,
                                          border: el.borderWidth ? `${el.borderWidth}px ${el.borderStyle || 'solid'} ${el.borderColor || '#0f172a'}` : undefined
                                        }}
                                      >
                                        {renderTextContent(el.text)}
                                      </div>
                                    )}

                                    {/* Logo */}
                                    {el.type === 'image' && (
                                      <div className="w-full h-full flex items-center justify-center p-1 bg-white/80 rounded overflow-hidden">
                                        {activeLogoUrl ? (
                                          <img src={activeLogoUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
                                        ) : (
                                          <div className="w-full h-full border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                                            LOGO
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* QR Code */}
                                    {el.type === 'qr' && (
                                      <div className="w-full h-full p-1 bg-white rounded flex items-center justify-center overflow-hidden">
                                        {qrPreviewDataUrl ? (
                                          <img src={qrPreviewDataUrl} alt="QR" className="w-full h-full object-contain" />
                                        ) : (
                                          <div className="w-full h-full border border-slate-300 flex items-center justify-center text-[9px] text-slate-400 font-bold">
                                            QR
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* Badge */}
                                    {el.type === 'badge' && (
                                      <div
                                        style={{
                                          width: '100%',
                                          height: '100%',
                                          color: el.color || '#047857',
                                          backgroundColor: bgVal || '#ecfdf5',
                                          fontSize: `${el.fontSizePt || Math.round((el.fontSize || 12) * 0.72)}pt`,
                                          fontWeight: el.fontWeight || 'bold',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          borderRadius: '4px',
                                          border: `1px solid ${el.color || '#047857'}`
                                        }}
                                      >
                                        {el.text}
                                      </div>
                                    )}

                                    {/* Shape */}
                                    {el.type === 'shape' && (
                                      <div className="w-full h-full relative overflow-hidden flex items-center justify-center">
                                        {el.shapeType === 'line' || el.shapeType === 'divider' ? (
                                          <div
                                            style={{
                                              width: '100%',
                                              height: `${el.borderWidth || 2}px`,
                                              backgroundColor: el.borderColor || el.color || '#0f172a'
                                            }}
                                          />
                                        ) : el.shapeType === 'circle' ? (
                                          <div
                                            style={{
                                              width: '100%',
                                              height: '100%',
                                              borderRadius: '50%',
                                              backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                              border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                                            }}
                                          />
                                        ) : (
                                          <div
                                            style={{
                                              width: '100%',
                                              height: '100%',
                                              borderRadius: `${el.shapeType === 'rounded_rect' ? (el.borderRadius ?? 8) : (el.borderRadius ?? 0)}px`,
                                              backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                              border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                                            }}
                                          />
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Slot Badge & Disabled State Overlay */}
                          {isEnabled ? (
                            <>
                              <div className="absolute top-1 left-1 z-20 px-1 py-0.2 bg-slate-950/75 text-white font-mono text-[7px] font-bold rounded">
                                #{idx + 1}
                              </div>
                              <div className="absolute top-1 right-1 z-20 w-2 h-2 bg-emerald-500 border border-white rounded-full shadow-xs" />
                            </>
                          ) : (
                            <div className="absolute inset-0 bg-slate-200/85 backdrop-blur-[1px] flex flex-col items-center justify-center z-20 border-2 border-dashed border-slate-300">
                              <span className="text-[9px] font-mono font-bold text-slate-500 bg-white/90 px-2 py-0.5 rounded shadow-xs">
                                Slot #{idx + 1} Skipped
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* VIEW 2: MAGNIFIED 100% SINGLE LABEL PREVIEW */}
              {sheetViewMode === 'magnified' && (
                <div className="flex flex-col items-center justify-center space-y-4 my-auto">
                  <div className="text-xs font-mono text-slate-400">
                    High-Definition 100% Scale Single Label Preview (2.625" × 1.000")
                  </div>
                  {/* 100% WYSIWYG High-Definition Single Label */}
                  {capturedLabelUrl ? (
                    <img
                      src={capturedLabelUrl}
                      alt="High-Definition 100% Scale Single Label"
                      style={{
                        width: `${CANVAS_WIDTH_PX}px`,
                        height: `${CANVAS_HEIGHT_PX}px`
                      }}
                      className="rounded-lg shadow-2xl border-2 border-slate-300 object-contain bg-white"
                    />
                  ) : (
                    <div
                      style={{
                        width: `${CANVAS_WIDTH_PX}px`,
                        height: `${CANVAS_HEIGHT_PX}px`,
                        backgroundColor: '#ffffff'
                      }}
                      className="relative rounded-lg shadow-2xl border-2 border-slate-300 overflow-hidden"
                    >
                      <div className="absolute inset-2 border border-dashed border-slate-300 pointer-events-none rounded" />
                      {elements.map(el => {
                        const bgVal = el.backgroundColor || el.bgColor;
                        return (
                          <div
                            key={el.id}
                            style={{
                              position: 'absolute',
                              left: `${el.x}px`,
                              top: `${el.y}px`,
                              width: `${el.width}px`,
                              height: `${el.height}px`,
                              zIndex: el.zIndex || 1,
                              backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : undefined
                            }}
                          >
                            {(el.type === 'text' || el.type === 'date_banner') && (
                              <div
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  fontFamily: el.fontFamily ? `"${el.fontFamily}", sans-serif` : 'sans-serif',
                                  fontSize: `${el.fontSizePt || Math.round((el.fontSize || 14) * 0.72)}pt`,
                                  fontWeight: el.fontWeight || 'bold',
                                  color: el.color || '#0f172a',
                                  display: 'flex',
                                  alignItems: 'center',
                                  padding: '2px 4px',
                                  overflow: 'hidden',
                                  wordBreak: 'break-word',
                                  lineHeight: 1.2,
                                  borderRadius: `${el.borderRadius || 0}px`,
                                  border: el.borderWidth ? `${el.borderWidth}px ${el.borderStyle || 'solid'} ${el.borderColor || '#0f172a'}` : undefined
                                }}
                              >
                                {renderTextContent(el.text)}
                              </div>
                            )}
                            {el.type === 'image' && (
                              <div className="w-full h-full flex items-center justify-center p-1 bg-white/80 rounded overflow-hidden">
                                {activeLogoUrl ? (
                                  <img src={activeLogoUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
                                ) : (
                                  <div className="w-full h-full border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                                    LOGO
                                  </div>
                                )}
                              </div>
                            )}
                            {el.type === 'qr' && (
                              <div className="w-full h-full p-1 bg-white rounded flex items-center justify-center overflow-hidden">
                                {qrPreviewDataUrl ? (
                                  <img src={qrPreviewDataUrl} alt="QR" className="w-full h-full object-contain" />
                                ) : (
                                  <div className="w-full h-full border border-slate-300 flex items-center justify-center text-[9px] text-slate-400 font-bold">
                                    QR
                                  </div>
                                )}
                              </div>
                            )}
                            {el.type === 'badge' && (
                              <div
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  color: el.color || '#047857',
                                  backgroundColor: bgVal || '#ecfdf5',
                                  fontSize: `${el.fontSizePt || Math.round((el.fontSize || 12) * 0.72)}pt`,
                                  fontWeight: el.fontWeight || 'bold',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: '4px',
                                  border: `1px solid ${el.color || '#047857'}`
                                }}
                              >
                                {el.text}
                              </div>
                            )}
                            {el.type === 'shape' && (
                              <div className="w-full h-full relative overflow-hidden flex items-center justify-center">
                                {el.shapeType === 'line' || el.shapeType === 'divider' ? (
                                  <div
                                    style={{
                                      width: '100%',
                                      height: `${el.borderWidth || 2}px`,
                                      backgroundColor: el.borderColor || el.color || '#0f172a'
                                    }}
                                  />
                                ) : el.shapeType === 'circle' ? (
                                  <div
                                    style={{
                                      width: '100%',
                                      height: '100%',
                                      borderRadius: '50%',
                                      backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                      border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: '100%',
                                      height: '100%',
                                      borderRadius: `${el.shapeType === 'rounded_rect' ? (el.borderRadius ?? 8) : (el.borderRadius ?? 0)}px`,
                                      backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : 'transparent',
                                      border: `${el.borderWidth ?? 2}px ${el.borderStyle || 'solid'} ${el.borderColor || el.color || '#0f172a'}`
                                    }}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Modal Action Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
              <span className="text-xs text-slate-400">
                Calibrated to 100% scale without browser margin scaling. Fits standard Avery 5160 sheets.
              </span>

              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleDownloadSheetPdf}
                  disabled={printingStatus !== 'idle' || selectedSheetSlots.size === 0}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl text-xs border border-slate-700 transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>
                    {printingStatus === 'downloading'
                      ? 'Generating PDF...'
                      : printRenderMode === 'pixel_match'
                      ? 'Download 100% Match PDF'
                      : 'Download Vector PDF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintSheet}
                  disabled={printingStatus !== 'idle' || selectedSheetSlots.size === 0}
                  className="flex-1 sm:flex-none px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-xs shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>
                    {printingStatus === 'printing' ? 'Opening Print Dialog...' : 'Print Avery 5160 Sheet'}
                  </span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
