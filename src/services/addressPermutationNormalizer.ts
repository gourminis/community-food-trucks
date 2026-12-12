/**
 * Washington State Cadastral Pre-Validation String Normalizer
 * Manages compound-token permutations, directional markers, and suffix aliases
 * to eliminate GIS mapping drops across composite-word street networks.
 */

export interface NormalizedPermutation {
  street: string;
  variantType: 'CANONICAL' | 'COMPOUND_SPLIT' | 'COMPOUND_FUSED' | 'SUFFIX_ALIAS' | 'DIRECTIONAL_CANONICAL';
}

const COMPOUND_WORD_MAP: Record<string, string[]> = {
  northshore: ['north shore', 'northshore'],
  'north shore': ['northshore', 'north shore'],
  southcenter: ['south center', 'southcenter'],
  'south center': ['southcenter', 'south center'],
  clearview: ['clear view', 'clearview'],
  'clear view': ['clearview', 'clear view'],
  crossroads: ['cross roads', 'crossroads'],
  'cross roads': ['crossroads', 'cross roads'],
  woodinville: ['woodinville'],
  lakewood: ['lake wood', 'lakewood'],
  silverlake: ['silver lake', 'silverlake'],
};

const SUFFIX_ALIASES: Record<string, string[]> = {
  blvd: ['blvd', 'pkwy', 'parkway'],
  boulevard: ['blvd', 'pkwy', 'parkway'],
  pkwy: ['pkwy', 'blvd', 'parkway'],
  parkway: ['pkwy', 'blvd', 'parkway'],
  way: ['way', 'dr'],
  st: ['st', 'street'],
  ave: ['ave', 'avenue'],
  dr: ['dr', 'drive'],
  rd: ['rd', 'road'],
  ct: ['ct', 'court'],
  ln: ['ln', 'lane'],
  pl: ['pl', 'place'],
};

export class AddressPermutationNormalizer {
  /**
   * Universal USPS Publication 28 Directional Normalization
   * Transforms compound/separated/punctuated directional variations:
   * - "South East", "Southeast", "S.E.", "S E", "South-East", "s.e." -> "SE"
   * - "North West", "Northwest", "N.W.", "N W", "North-West", "n.w." -> "NW"
   * - "North East", "Northeast", "N.E.", "N E", "North-East", "n.e." -> "NE"
   * - "South West", "Southwest", "S.W.", "S W", "South-West", "s.w." -> "SW"
   * - "North", "N." -> "N"
   * - "South", "S." -> "S"
   * - "East", "E." -> "E"
   * - "West", "W." -> "W"
   */
  public static standardizeDirectionals(text: string): string {
    if (!text) return '';

    let res = text;

    // 1. Compound directionals (SE, NW, NE, SW)
    res = res.replace(/\b(?:south[\s-]*east|s\.?\s*e\.?)\b/gi, 'SE');
    res = res.replace(/\b(?:north[\s-]*west|n\.?\s*w\.?)\b/gi, 'NW');
    res = res.replace(/\b(?:north[\s-]*east|n\.?\s*e\.?)\b/gi, 'NE');
    res = res.replace(/\b(?:south[\s-]*west|s\.?\s*w\.?)\b/gi, 'SW');

    // 2. Cardinal directionals (N, S, E, W) - with word boundary
    res = res.replace(/\b(?:north|n\.)\b/gi, 'N');
    res = res.replace(/\b(?:south|s\.)\b/gi, 'S');
    res = res.replace(/\b(?:east|e\.)\b/gi, 'E');
    res = res.replace(/\b(?:west|w\.)\b/gi, 'W');

    // 3. Normalize ordinal spacing: "134 th" -> "134th", "212 th" -> "212th"
    res = res.replace(/\b(\d+)\s+(st|nd|rd|th)\b/gi, '$1$2');

    return res;
  }

  /**
   * Sanitizes text spacing, directional markers, and periods
   */
  public static sanitize(text: string): string {
    const standardized = this.standardizeDirectionals(text || '');
    return standardized
      .replace(/[.,#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Generates prioritized permutations for address strings containing composite words
   */
  public static generatePermutations(rawStreet: string): NormalizedPermutation[] {
    const cleanStreet = this.sanitize(rawStreet);
    if (!cleanStreet) return [];

    const permutations: NormalizedPermutation[] = [
      { street: cleanStreet, variantType: 'CANONICAL' },
    ];

    const lower = cleanStreet.toLowerCase();

    // 1. Compound Word Expansion & Fusion Matrix
    for (const [key, variants] of Object.entries(COMPOUND_WORD_MAP)) {
      const regex = new RegExp(`\\b${key}\\b`, 'gi');
      if (regex.test(lower)) {
        for (const variant of variants) {
          const replaced = cleanStreet.replace(regex, () => {
            return variant
              .split(' ')
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(' ');
          });

          if (!permutations.some((p) => p.street.toLowerCase() === replaced.toLowerCase())) {
            permutations.push({
              street: replaced,
              variantType: variant.includes(' ') ? 'COMPOUND_SPLIT' : 'COMPOUND_FUSED',
            });
          }
        }
      }
    }

    // 2. Suffix Synonyms Cross-Matching (e.g. Blvd vs Pkwy)
    const currentList = [...permutations];
    for (const perm of currentList) {
      for (const [suffixKey, aliasList] of Object.entries(SUFFIX_ALIASES)) {
        const suffixRegex = new RegExp(`\\b${suffixKey}\\b`, 'gi');
        if (suffixRegex.test(perm.street.toLowerCase())) {
          for (const alias of aliasList) {
            const transformed = perm.street.replace(suffixRegex, () =>
              alias.length <= 4 ? alias.toUpperCase() : alias.charAt(0).toUpperCase() + alias.slice(1)
            );
            if (!permutations.some((p) => p.street.toLowerCase() === transformed.toLowerCase())) {
              permutations.push({
                street: transformed,
                variantType: 'SUFFIX_ALIAS',
              });
            }
          }
        }
      }
    }

    return permutations;
  }
}
