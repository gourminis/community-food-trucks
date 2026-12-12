export interface GoogleFontOption {
  id: string;
  name: string;
  family: string;
  category: 'sans' | 'serif' | 'display' | 'handwriting' | 'monospace';
  googleFontsQuery: string;
  weights: number[];
  sampleText: string;
}

export const CURATED_GOOGLE_FONTS: GoogleFontOption[] = [
  // --- Modern & Clean Sans-Serif ---
  {
    id: 'inter',
    name: 'Inter',
    family: '"Inter", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Inter:wght@400;600;700;900',
    weights: [400, 600, 700, 900],
    sampleText: 'Organic Sliced Tomatoes'
  },
  {
    id: 'roboto',
    name: 'Roboto',
    family: '"Roboto", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Roboto:wght@400;500;700;900',
    weights: [400, 500, 700, 900],
    sampleText: 'Kitchen Prep Station 1'
  },
  {
    id: 'poppins',
    name: 'Poppins',
    family: '"Poppins", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Poppins:wght@400;600;700;900',
    weights: [400, 600, 700, 900],
    sampleText: 'Fresh Gourmet Tacos'
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    family: '"Montserrat", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Montserrat:wght@400;600;700;900',
    weights: [400, 600, 700, 900],
    sampleText: 'Smoked Brisket Slider'
  },
  {
    id: 'open-sans',
    name: 'Open Sans',
    family: '"Open Sans", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Open+Sans:wght@400;600;700;800',
    weights: [400, 600, 700, 800],
    sampleText: 'Refrigerated Below 41°F'
  },

  // --- Bold Display & Packaging ---
  {
    id: 'oswald',
    name: 'Oswald',
    family: '"Oswald", sans-serif',
    category: 'display',
    googleFontsQuery: 'Oswald:wght@400;600;700',
    weights: [400, 600, 700],
    sampleText: 'EXP: OCT 12 18:00'
  },
  {
    id: 'bebas-neue',
    name: 'Bebas Neue',
    family: '"Bebas Neue", sans-serif',
    category: 'display',
    googleFontsQuery: 'Bebas+Neue',
    weights: [400],
    sampleText: 'MARINATED CARNITAS'
  },
  {
    id: 'anton',
    name: 'Anton',
    family: '"Anton", sans-serif',
    category: 'display',
    googleFontsQuery: 'Anton',
    weights: [400],
    sampleText: 'KEEP REFRIGERATED'
  },
  {
    id: 'playfair-display',
    name: 'Playfair Display',
    family: '"Playfair Display", serif',
    category: 'serif',
    googleFontsQuery: 'Playfair+Display:wght@400;600;700;900',
    weights: [400, 600, 700, 900],
    sampleText: 'Artisan Truffle Aioli'
  },
  {
    id: 'alfa-slab-one',
    name: 'Alfa Slab One',
    family: '"Alfa Slab One", serif',
    category: 'display',
    googleFontsQuery: 'Alfa+Slab+One',
    weights: [400],
    sampleText: 'TAMPER SEALED'
  },

  // --- Artisan, Bistro & Handcrafted ---
  {
    id: 'caveat',
    name: 'Caveat',
    family: '"Caveat", cursive',
    category: 'handwriting',
    googleFontsQuery: 'Caveat:wght@400;600;700',
    weights: [400, 600, 700],
    sampleText: 'Chef Fresh Handcrafted'
  },
  {
    id: 'pacifico',
    name: 'Pacifico',
    family: '"Pacifico", cursive',
    category: 'handwriting',
    googleFontsQuery: 'Pacifico',
    weights: [400],
    sampleText: 'Delicious Bites'
  },
  {
    id: 'dancing-script',
    name: 'Dancing Script',
    family: '"Dancing Script", cursive',
    category: 'handwriting',
    googleFontsQuery: 'Dancing+Script:wght@400;600;700',
    weights: [400, 600, 700],
    sampleText: 'Special Catering Batch'
  },
  {
    id: 'comfortaa',
    name: 'Comfortaa',
    family: '"Comfortaa", sans-serif',
    category: 'sans',
    googleFontsQuery: 'Comfortaa:wght@400;600;700',
    weights: [400, 600, 700],
    sampleText: 'Plant-Based Kitchen'
  },

  // --- Technical & Commercial Kitchen Monospace ---
  {
    id: 'courier-prime',
    name: 'Courier Prime',
    family: '"Courier Prime", monospace',
    category: 'monospace',
    googleFontsQuery: 'Courier+Prime:wght@400;700',
    weights: [400, 700],
    sampleText: 'LOT: #88219-A · TANK 2'
  },
  {
    id: 'roboto-mono',
    name: 'Roboto Mono',
    family: '"Roboto Mono", monospace',
    category: 'monospace',
    googleFontsQuery: 'Roboto+Mono:wght@400;600;700',
    weights: [400, 600, 700],
    sampleText: 'PREP: 10/08 08:30'
  },
  {
    id: 'orbitron',
    name: 'Orbitron',
    family: '"Orbitron", sans-serif',
    category: 'display',
    googleFontsQuery: 'Orbitron:wght@500;700;900',
    weights: [500, 700, 900],
    sampleText: 'CRITICAL TEMP LOG'
  },
  {
    id: 'space-mono',
    name: 'Space Mono',
    family: '"Space Mono", monospace',
    category: 'monospace',
    googleFontsQuery: 'Space+Mono:wght@400;700',
    weights: [400, 700],
    sampleText: 'DISCARD AFTER 4H'
  }
];

class GoogleFontManager {
  private loadedFonts = new Set<string>();

  /**
   * Dynamically loads a Google Font by font identifier
   */
  async loadFont(fontId: string): Promise<void> {
    if (this.loadedFonts.has(fontId)) return;

    const font = CURATED_GOOGLE_FONTS.find(f => f.id === fontId);
    if (!font) return;

    const linkId = `google-font-${font.id}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.crossOrigin = 'anonymous';
      link.href = `https://fonts.googleapis.com/css2?family=${font.googleFontsQuery}&display=swap`;
      document.head.appendChild(link);
    }

    this.loadedFonts.add(fontId);

    // Optional document.fonts ready check
    if (typeof document !== 'undefined' && 'fonts' in document) {
      try {
        await (document as any).fonts.ready;
      } catch (_) {}
    }
  }

  /**
   * Preload popular default fonts
   */
  preloadPopularFonts(): void {
    const popular = ['inter', 'roboto', 'oswald', 'bebas-neue', 'courier-prime', 'caveat'];
    popular.forEach(id => this.loadFont(id));
  }

  /**
   * Get font details by ID
   */
  getFontById(fontId: string): GoogleFontOption {
    return CURATED_GOOGLE_FONTS.find(f => f.id === fontId) || CURATED_GOOGLE_FONTS[0];
  }
}

export const googleFontManager = new GoogleFontManager();
