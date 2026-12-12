/**
 * Standard Sheet Stock & Multi-Label Layout Engine
 * Pre-calibrated for standard 8.5" x 11" US Letter paper formats.
 */

export type SheetTemplateId = 
  | 'sheet_5160' 
  | 'sheet_5163' 
  | 'sheet_5371' 
  | 'sheet_22807' 
  | 'sheet_5164'
  // Backwards compatibility aliases
  | 'avery_5160'
  | 'avery_5163'
  | 'avery_5371'
  | 'avery_22807'
  | 'avery_5164';

export type AveryTemplateId = SheetTemplateId;

export interface SheetTemplate {
  id: SheetTemplateId;
  name: string;
  code: string;
  description: string;
  columns: number;
  rows: number;
  itemsPerPage: number;
  itemWidthInches: number;
  itemHeightInches: number;
  marginTopInches: number;
  marginLeftInches: number;
  gapXInches: number;
  gapYInches: number;
  isCircular?: boolean;
  recommendedUsage: string;
  badge: string;
}

export type AveryTemplate = SheetTemplate;

export const SHEET_TEMPLATES: Record<string, SheetTemplate> = {
  sheet_5160: {
    id: 'sheet_5160',
    name: 'Sheet 5160 Address & Safety Stickers',
    code: '5160',
    description: '30 mini stickers per sheet (1" x 2.625") for food prep dating and mini QR badges',
    columns: 3,
    rows: 10,
    itemsPerPage: 30,
    itemWidthInches: 2.625,
    itemHeightInches: 1.0,
    marginTopInches: 0.5,
    marginLeftInches: 0.1875,
    gapXInches: 0.125,
    gapYInches: 0.0,
    recommendedUsage: 'Food Prep Safety Labels & Mini Item Stickers',
    badge: '30 Per Page'
  },
  sheet_5163: {
    id: 'sheet_5163',
    name: 'Sheet 5163 Shipping & Container Labels',
    code: '5163',
    description: '10 labels per sheet (2" x 4") for catering packaging, meal prep trays & window signs',
    columns: 2,
    rows: 5,
    itemsPerPage: 10,
    itemWidthInches: 4.0,
    itemHeightInches: 2.0,
    marginTopInches: 0.5,
    marginLeftInches: 0.1875,
    gapXInches: 0.125,
    gapYInches: 0.0,
    recommendedUsage: 'Catering Trays, Large Bags & Window Decals',
    badge: '10 Per Page'
  },
  sheet_5371: {
    id: 'sheet_5371',
    name: 'Sheet 5371 Clean Edge Business Cards',
    code: '5371',
    description: '10 cards per sheet (2" x 3.5") for takeout bag inserts, punch cards & counter handouts',
    columns: 2,
    rows: 5,
    itemsPerPage: 10,
    itemWidthInches: 3.5,
    itemHeightInches: 2.0,
    marginTopInches: 0.5,
    marginLeftInches: 0.75,
    gapXInches: 0.0,
    gapYInches: 0.0,
    recommendedUsage: 'Business Cards, Reorder Promos & Napkin Box Inserts',
    badge: '10 Per Page'
  },
  sheet_22807: {
    id: 'sheet_22807',
    name: 'Sheet 22807 2" Round Decals & Seals',
    code: '22807',
    description: '12 round seals per sheet (2" diameter) for beverage lids, sauce cups & tamper seals',
    columns: 3,
    rows: 4,
    itemsPerPage: 12,
    itemWidthInches: 2.0,
    itemHeightInches: 2.0,
    marginTopInches: 0.75,
    marginLeftInches: 0.75,
    gapXInches: 0.5,
    gapYInches: 0.5,
    isCircular: true,
    recommendedUsage: 'Drink Cup Lids, Sauce Jars & Tamper-Evident Bag Seals',
    badge: '12 Per Page'
  },
  sheet_5164: {
    id: 'sheet_5164',
    name: 'Sheet 5164 Large Buffet & Warmer Labels',
    code: '5164',
    description: '6 large labels per sheet (3.33" x 4") for catering chafing dishes and bulk trays',
    columns: 2,
    rows: 3,
    itemsPerPage: 6,
    itemWidthInches: 4.0,
    itemHeightInches: 3.333,
    marginTopInches: 0.5,
    marginLeftInches: 0.1875,
    gapXInches: 0.125,
    gapYInches: 0.0,
    recommendedUsage: 'Catering Buffet Warmers, Bulk Boxes & Delivery Crates',
    badge: '6 Per Page'
  }
};

// Aliases for backwards compatibility with any existing saved record IDs
SHEET_TEMPLATES.avery_5160 = SHEET_TEMPLATES.sheet_5160;
SHEET_TEMPLATES.avery_5163 = SHEET_TEMPLATES.sheet_5163;
SHEET_TEMPLATES.avery_5371 = SHEET_TEMPLATES.sheet_5371;
SHEET_TEMPLATES.avery_22807 = SHEET_TEMPLATES.sheet_22807;
SHEET_TEMPLATES.avery_5164 = SHEET_TEMPLATES.sheet_5164;

export const AVERY_TEMPLATES = SHEET_TEMPLATES;

export interface SheetCellCoordinate {
  index: number;
  row: number;
  col: number;
  leftInches: number;
  topInches: number;
  widthInches: number;
  heightInches: number;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
  isCircular?: boolean;
}

export const sheetLayoutService = {
  getTemplate(id: string): SheetTemplate {
    return SHEET_TEMPLATES[id] || SHEET_TEMPLATES.sheet_5160;
  },

  getAllTemplates(): SheetTemplate[] {
    // Return unique canonical templates
    return [
      SHEET_TEMPLATES.sheet_5160,
      SHEET_TEMPLATES.sheet_5163,
      SHEET_TEMPLATES.sheet_5371,
      SHEET_TEMPLATES.sheet_22807,
      SHEET_TEMPLATES.sheet_5164
    ];
  },

  /**
   * Calculate cell coordinates on an 8.5" x 11" US Letter sheet
   */
  calculateGridCoordinates(templateId: string): SheetCellCoordinate[] {
    const tmpl = this.getTemplate(templateId);
    const PAGE_WIDTH = 8.5;
    const PAGE_HEIGHT = 11.0;

    const cells: SheetCellCoordinate[] = [];
    let cellIdx = 0;

    for (let r = 0; r < tmpl.rows; r++) {
      for (let c = 0; c < tmpl.columns; c++) {
        const leftInches = tmpl.marginLeftInches + c * (tmpl.itemWidthInches + tmpl.gapXInches);
        const topInches = tmpl.marginTopInches + r * (tmpl.itemHeightInches + tmpl.gapYInches);

        cells.push({
          index: cellIdx++,
          row: r,
          col: c,
          leftInches,
          topInches,
          widthInches: tmpl.itemWidthInches,
          heightInches: tmpl.itemHeightInches,
          leftPercent: (leftInches / PAGE_WIDTH) * 100,
          topPercent: (topInches / PAGE_HEIGHT) * 100,
          widthPercent: (tmpl.itemWidthInches / PAGE_WIDTH) * 100,
          heightPercent: (tmpl.itemHeightInches / PAGE_HEIGHT) * 100,
          isCircular: Boolean(tmpl.isCircular)
        });
      }
    }

    return cells;
  }
};
