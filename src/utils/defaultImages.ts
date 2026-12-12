/**
 * Default Placeholder Images and Branding Utilities
 * Provides vibrant, category-tailored cover banners and logo badges for food trucks
 * that have not uploaded custom branding photos.
 */

// High-quality, reliable CDN cover banner placeholders organized by cuisine category
export const DEFAULT_COVER_BANNERS = {
  general: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1600&q=80', // Vibrant food truck festival at night
  tacos: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=1600&q=80', // Gourmet street tacos
  bbq: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1600&q=80', // Smoked BBQ & burgers
  asian: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1600&q=80', // Asian street food spread
  dessert: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1600&q=80', // Ice cream & sweet treats
  coffee: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1600&q=80', // Espresso & specialty coffee
  mediterranean: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1600&q=80', // Gyros & skewers
  indian: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1600&q=80', // Curry & naan street food
};

// High-quality logo badge placeholders organized by cuisine category
export const DEFAULT_LOGOS = {
  general: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=400&q=80', // Food truck badge logo
  tacos: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=400&q=80', // Taco close-up icon
  bbq: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=400&q=80', // BBQ grill badge
  asian: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=400&q=80', // Ramen bowl icon
  dessert: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=400&q=80', // Dessert emblem
  coffee: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=400&q=80', // Coffee cup badge
  mediterranean: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80', // Fresh salad emblem
  indian: 'https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=400&q=80', // Indian spice emblem
};

/**
 * Helper to select appropriate cover banner placeholder based on cuisine
 */
export function getDefaultCoverBanner(cuisine?: string): string {
  if (!cuisine) return DEFAULT_COVER_BANNERS.general;
  const c = cuisine.toLowerCase();

  if (c.includes('taco') || c.includes('mexican') || c.includes('burrito') || c.includes('latin')) {
    return DEFAULT_COVER_BANNERS.tacos;
  }
  if (c.includes('bbq') || c.includes('barbecue') || c.includes('burger') || c.includes('grill') || c.includes('american')) {
    return DEFAULT_COVER_BANNERS.bbq;
  }
  if (c.includes('asian') || c.includes('thai') || c.includes('ramen') || c.includes('japanese') || c.includes('chinese') || c.includes('vietnamese') || c.includes('korean') || c.includes('sushi')) {
    return DEFAULT_COVER_BANNERS.asian;
  }
  if (c.includes('dessert') || c.includes('ice cream') || c.includes('sweet') || c.includes('bakery') || c.includes('donut') || c.includes('waffle')) {
    return DEFAULT_COVER_BANNERS.dessert;
  }
  if (c.includes('coffee') || c.includes('tea') || c.includes('beverage') || c.includes('boba') || c.includes('smoothie')) {
    return DEFAULT_COVER_BANNERS.coffee;
  }
  if (c.includes('mediterranean') || c.includes('greek') || c.includes('falafel') || c.includes('gyro') || c.includes('middle eastern')) {
    return DEFAULT_COVER_BANNERS.mediterranean;
  }
  if (c.includes('indian') || c.includes('curry')) {
    return DEFAULT_COVER_BANNERS.indian;
  }

  return DEFAULT_COVER_BANNERS.general;
}

/**
 * Helper to select appropriate logo placeholder based on cuisine
 */
export function getDefaultLogo(cuisine?: string): string {
  if (!cuisine) return DEFAULT_LOGOS.general;
  const c = cuisine.toLowerCase();

  if (c.includes('taco') || c.includes('mexican') || c.includes('burrito') || c.includes('latin')) {
    return DEFAULT_LOGOS.tacos;
  }
  if (c.includes('bbq') || c.includes('barbecue') || c.includes('burger') || c.includes('grill') || c.includes('american')) {
    return DEFAULT_LOGOS.bbq;
  }
  if (c.includes('asian') || c.includes('thai') || c.includes('ramen') || c.includes('japanese') || c.includes('chinese') || c.includes('vietnamese') || c.includes('korean')) {
    return DEFAULT_LOGOS.asian;
  }
  if (c.includes('dessert') || c.includes('ice cream') || c.includes('sweet') || c.includes('bakery')) {
    return DEFAULT_LOGOS.dessert;
  }
  if (c.includes('coffee') || c.includes('tea') || c.includes('beverage') || c.includes('boba')) {
    return DEFAULT_LOGOS.coffee;
  }
  if (c.includes('mediterranean') || c.includes('greek') || c.includes('falafel') || c.includes('gyro')) {
    return DEFAULT_LOGOS.mediterranean;
  }
  if (c.includes('indian') || c.includes('curry')) {
    return DEFAULT_LOGOS.indian;
  }

  return DEFAULT_LOGOS.general;
}

/**
 * High-quality promotional graphic banners for secondary banner strips
 */
export const DEFAULT_PROMO_GRAPHICS = {
  general: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
  tacos: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80',
  bbq: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=80',
  asian: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1200&q=80',
  dessert: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=1200&q=80',
  coffee: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80',
  mediterranean: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
  indian: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1200&q=80',
};

import { addCacheBuster, appendCacheBuster, createCacheBustedUrl } from './imageUtils';

export { addCacheBuster, appendCacheBuster, createCacheBustedUrl };

function extractTruckCacheKey(truck?: { updatedAt?: any; id?: string } | null): string | undefined {
  if (!truck) return undefined;
  if (truck.updatedAt) {
    if (typeof truck.updatedAt.toMillis === 'function') {
      return String(truck.updatedAt.toMillis());
    }
    if (typeof truck.updatedAt.seconds === 'number') {
      return String(truck.updatedAt.seconds * 1000);
    }
    if (typeof truck.updatedAt === 'string' || typeof truck.updatedAt === 'number') {
      return String(truck.updatedAt);
    }
  }
  return undefined;
}

/**
 * Safely resolves food truck cover banner image with fallback and cache-busting
 */
export function getTruckCoverImage(truck?: { truckPhoto?: string; image?: string; cuisine?: string; profileImage?: string; updatedAt?: any } | null): string {
  if (!truck) return DEFAULT_COVER_BANNERS.general;
  let raw = '';
  if (truck.truckPhoto && truck.truckPhoto.trim()) raw = truck.truckPhoto;
  else if (truck.image && truck.image.trim()) raw = truck.image;
  else if (truck.profileImage && truck.profileImage.trim()) raw = truck.profileImage;
  else raw = getDefaultCoverBanner(truck.cuisine);

  const cacheKey = extractTruckCacheKey(truck);
  return addCacheBuster(raw, cacheKey);
}

/**
 * Safely resolves primary food truck profile photo with fallback and cache-busting
 */
export function getTruckProfileImage(truck?: { profileImage?: string; truckPhoto?: string; image?: string; logo?: string; cuisine?: string; updatedAt?: any } | null): string {
  if (!truck) return DEFAULT_COVER_BANNERS.general;
  let raw = '';
  if (truck.profileImage && truck.profileImage.trim()) raw = truck.profileImage;
  else if (truck.truckPhoto && truck.truckPhoto.trim()) raw = truck.truckPhoto;
  else if (truck.image && truck.image.trim()) raw = truck.image;
  else raw = getDefaultCoverBanner(truck.cuisine);

  const cacheKey = extractTruckCacheKey(truck);
  return addCacheBuster(raw, cacheKey);
}

/**
 * Safely resolves secondary promotional banner graphic with fallback
 */
export function getTruckPromoGraphic(truck?: { promoGraphic?: string; cuisine?: string } | null): string {
  if (!truck) return DEFAULT_PROMO_GRAPHICS.general;
  if (truck.promoGraphic && truck.promoGraphic.trim()) return truck.promoGraphic;
  
  const c = (truck.cuisine || '').toLowerCase();
  if (c.includes('taco') || c.includes('mexican') || c.includes('burrito') || c.includes('latin')) {
    return DEFAULT_PROMO_GRAPHICS.tacos;
  }
  if (c.includes('bbq') || c.includes('barbecue') || c.includes('burger') || c.includes('grill')) {
    return DEFAULT_PROMO_GRAPHICS.bbq;
  }
  if (c.includes('asian') || c.includes('thai') || c.includes('ramen') || c.includes('chinese') || c.includes('korean')) {
    return DEFAULT_PROMO_GRAPHICS.asian;
  }
  if (c.includes('dessert') || c.includes('ice cream') || c.includes('sweet') || c.includes('bakery')) {
    return DEFAULT_PROMO_GRAPHICS.dessert;
  }
  if (c.includes('coffee') || c.includes('tea') || c.includes('beverage')) {
    return DEFAULT_PROMO_GRAPHICS.coffee;
  }
  if (c.includes('mediterranean') || c.includes('greek') || c.includes('gyro')) {
    return DEFAULT_PROMO_GRAPHICS.mediterranean;
  }
  if (c.includes('indian') || c.includes('curry')) {
    return DEFAULT_PROMO_GRAPHICS.indian;
  }
  return DEFAULT_PROMO_GRAPHICS.general;
}

/**
 * Safely resolves food truck logo image with fallback and cache-busting
 */
export function getTruckLogoImage(truck?: { logo?: string; cuisine?: string; updatedAt?: any } | null): string {
  if (!truck) return DEFAULT_LOGOS.general;
  let raw = '';
  if (truck.logo && truck.logo.trim()) raw = truck.logo;
  else raw = getDefaultLogo(truck.cuisine);

  const cacheKey = extractTruckCacheKey(truck);
  return addCacheBuster(raw, cacheKey);
}
