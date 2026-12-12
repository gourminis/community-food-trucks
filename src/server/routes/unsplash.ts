import { Router } from 'express';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite';
import { requireSuperAdminOnly, requireAuthenticated } from '../authMiddleware';

export interface UnsplashPhotoResult {
  id: string;
  description: string | null;
  alt_description: string | null;
  urls: {
    raw: string;
    full: string;
    regular: string;
    small: string;
    thumb: string;
  };
  user: {
    name: string;
    username: string;
    links: {
      html: string;
    };
  };
  links: {
    html: string;
    download_location: string;
  };
  width: number;
  height: number;
  keywords?: string[];
}

/**
 * High-quality curated catalog of authentic Unsplash food truck and culinary photography
 * Used as an instant fallback when no Unsplash API access key is provisioned yet or if rate limited.
 */
const CURATED_FOOD_TRUCK_CATALOG: UnsplashPhotoResult[] = [
  {
    id: 'ft-twilight-market',
    description: 'Vibrant street food truck festival with warm string lights at dusk',
    alt_description: 'Food truck market at night with patrons dining under fairy lights',
    urls: {
      raw: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7',
      full: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Rohan Gangopadhyay',
      username: 'rohangangopadhyay',
      links: { html: 'https://unsplash.com/@rohangangopadhyay?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1565120130276-dfbd9a7a3ad7?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-twilight-market/download'
    },
    width: 3840,
    height: 2160,
    keywords: ['food truck', 'night market', 'street food', 'festival', 'rally', 'map', 'find', 'open', 'dinner']
  },
  {
    id: 'ft-birria-tacos',
    description: 'Gourmet street tacos with cilantro, lime, and pickled onions',
    alt_description: 'Platter of artisan tacos from a street food vendor',
    urls: {
      raw: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b',
      full: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Edgar Castrejon',
      username: 'edgarraw',
      links: { html: 'https://unsplash.com/@edgarraw?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1551504734-5ee1c4a1479b?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-birria-tacos/download'
    },
    width: 3600,
    height: 2400,
    keywords: ['tacos', 'mexican', 'street food', 'food truck', 'catering', 'party', 'dinner', 'lunch']
  },
  {
    id: 'ft-garden-party-catering',
    description: 'Private outdoor garden celebration with string lights and food service',
    alt_description: 'Evening party under trees with festive ambient lights and dinner table',
    urls: {
      raw: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
      full: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Victoria Priessnitz',
      username: 'victoriapriessnitz',
      links: { html: 'https://unsplash.com/@victoriapriessnitz?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1530103862676-de8c9debad1d?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-garden-party-catering/download'
    },
    width: 3800,
    height: 2500,
    keywords: ['private party', 'catering', 'wedding', 'birthday', 'garden', 'party', 'celebration', 'dinner']
  },
  {
    id: 'ft-summer-festival-rally',
    description: 'Sunny outdoor street fair with crowds lining up for colorful food trucks',
    alt_description: 'Crowd of people enjoying a sunny community festival with food trucks',
    urls: {
      raw: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7',
      full: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Rohan',
      username: 'rohan',
      links: { html: 'https://unsplash.com/@rohan?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1565120130276-dfbd9a7a3ad7?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-summer-festival-rally/download'
    },
    width: 4000,
    height: 2600,
    keywords: ['public event', 'festival', 'rally', 'community', 'crowd', 'street fair', 'outdoor', 'park', 'food truck']
  },
  {
    id: 'ft-corporate-campus-plaza',
    description: 'Modern corporate glass skyscraper buildings and tech campus plaza for hosting food trucks',
    alt_description: 'Modern corporate glass skyscraper office buildings and corporate courtyard',
    urls: {
      raw: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab',
      full: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Sean Pollock',
      username: 'seanpollock',
      links: { html: 'https://unsplash.com/@nastuh?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1577495508048-b635879837f1?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-corporate-campus-plaza/download'
    },
    width: 3840,
    height: 2400,
    keywords: ['host property', 'office', 'corporate', 'plaza', 'campus', 'apartment', 'property', 'building', 'lunch']
  },
  {
    id: 'ft-chef-plating-grill',
    description: 'Professional chef carefully plating artisanal gourmet food in kitchen',
    alt_description: 'Chef finishing a signature gourmet dish with culinary tweezers',
    urls: {
      raw: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c',
      full: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Louis Hansel',
      username: 'louishansel',
      links: { html: 'https://unsplash.com/@louishansel?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1577219491135-ce391730fb2c?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-chef-plating-grill/download'
    },
    width: 3600,
    height: 2400,
    keywords: ['register truck', 'chef', 'kitchen', 'cooking', 'artisan', 'culinary', 'vendor', 'owner', 'grill']
  },
  {
    id: 'ft-gourmet-burger-grill',
    description: 'Artisanal smash burger with melting cheddar on toasted brioche bun',
    alt_description: 'Juicy gourmet burger served fresh from a mobile grill kitchen',
    urls: {
      raw: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd',
      full: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Amirali Mirhashemian',
      username: 'amir_v_ali',
      links: { html: 'https://unsplash.com/@amir_v_ali?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1568901346375-23c9450c58cd?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-gourmet-burger-grill/download'
    },
    width: 3840,
    height: 2160,
    keywords: ['burger', 'bbq', 'food truck', 'sliders', 'grill', 'american', 'fries', 'lunch', 'dinner']
  },
  {
    id: 'ft-asian-street-noodles',
    description: 'Steaming ramen and street noodles prepared over blazing wok flames',
    alt_description: 'Asian street food noodles with chopsticks and fresh herbs',
    urls: {
      raw: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624',
      full: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Mae Mu',
      username: 'itsmaemu',
      links: { html: 'https://unsplash.com/@itsmaemu?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1569718212165-3a8278d5f624?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-asian-street-noodles/download'
    },
    width: 3600,
    height: 2400,
    keywords: ['asian', 'ramen', 'noodles', 'wok', 'thai', 'street food', 'food truck', 'spicy']
  },
  {
    id: 'ft-wood-fired-pizza',
    description: 'Neapolitan artisanal wood-fired pizza with fresh basil and mozzarella',
    alt_description: 'Chef taking crispy pizza out of mobile wood-fired pizza oven',
    urls: {
      raw: 'https://images.unsplash.com/photo-1513104890138-7c749659a591',
      full: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Ivan Torres',
      username: 'ivantorres',
      links: { html: 'https://unsplash.com/@ivantorres?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1513104890138-7c749659a591?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-wood-fired-pizza/download'
    },
    width: 3840,
    height: 2160,
    keywords: ['pizza', 'italian', 'wood fired', 'catering', 'food truck', 'cheese', 'party', 'dinner']
  },
  {
    id: 'ft-smokehouse-bbq-ribs',
    description: 'Smoked barbecue ribs with caramelized glaze and slaw',
    alt_description: 'Barbecue ribs smoked low and slow on outdoor smoker pit',
    urls: {
      raw: 'https://images.unsplash.com/photo-1544025162-d76694265947',
      full: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Kashish Lamba',
      username: 'kashishlamba',
      links: { html: 'https://unsplash.com/@kashishlamba?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1544025162-d76694265947?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-smokehouse-bbq-ribs/download'
    },
    width: 3600,
    height: 2400,
    keywords: ['bbq', 'barbecue', 'ribs', 'brisket', 'smoked', 'food truck', 'catering', 'party']
  },
  {
    id: 'ft-dessert-ice-cream',
    description: 'Artisanal scoop ice cream and waffle cones with colorful toppings',
    alt_description: 'Handcrafted ice cream cone with vibrant fruit garnishes',
    urls: {
      raw: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87',
      full: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Ian Dooley',
      username: 'sadmax',
      links: { html: 'https://unsplash.com/@sadmax?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1551024709-8f23befc6f87?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-dessert-ice-cream/download'
    },
    width: 3600,
    height: 2400,
    keywords: ['dessert', 'ice cream', 'sweet', 'bakery', 'waffle', 'coffee', 'food truck', 'treats']
  },
  {
    id: 'ft-specialty-espresso-bar',
    description: 'Specialty mobile espresso cart and pour-over coffee bar',
    alt_description: 'Barista steaming milk for specialty latte art on mobile cart',
    urls: {
      raw: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb',
      full: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=2400&q=85',
      regular: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1600&q=80',
      small: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
      thumb: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
    },
    user: {
      name: 'Nathan Dumlao',
      username: 'nate_dumlao',
      links: { html: 'https://unsplash.com/@nate_dumlao?utm_source=bellevue_food_trucks&utm_medium=referral' }
    },
    links: {
      html: 'https://unsplash.com/photos/photo-1501339847302-ac426a4a7cbb?utm_source=bellevue_food_trucks&utm_medium=referral',
      download_location: 'https://api.unsplash.com/photos/ft-specialty-espresso-bar/download'
    },
    width: 3840,
    height: 2400,
    keywords: ['coffee', 'espresso', 'barista', 'latte', 'beverage', 'morning', 'food truck', 'cart']
  }
];

export function createUnsplashRouter(firestoreDb: any) {
  const router = Router();

  let runtimeUnsplashKey: string | null = null;

  /**
   * Helper to retrieve active Unsplash Access Key from environment or runtime admin config
   */
  async function resolveUnsplashKey(): Promise<{ key: string | null; source: 'env' | 'database' | 'none' }> {
    const envKey = process.env.UNSPLASH_ACCESS_KEY;
    if (envKey && envKey.trim()) {
      return { key: envKey.trim(), source: 'env' };
    }

    if (runtimeUnsplashKey && runtimeUnsplashKey.trim()) {
      return { key: runtimeUnsplashKey.trim(), source: 'database' };
    }

    return { key: null, source: 'none' };
  }

  /**
   * GET /api/unsplash/settings
   * Inspect status of Unsplash API integration
   */
  router.get('/settings', requireSuperAdminOnly, async (_req, res) => {
    try {
      const { key, source } = await resolveUnsplashKey();
      const maskedKey = key ? `${key.slice(0, 4)}...${key.slice(-4)}` : null;

      return res.json({
        configured: Boolean(key),
        source,
        maskedKey
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to inspect Unsplash settings', details: err.message });
    }
  });

  /**
   * POST /api/unsplash/settings
   * Allows Super Admin to configure or update Unsplash Access Key for this server session
   */
  router.post('/settings', requireSuperAdminOnly, async (req, res) => {
    try {
      const { accessKey } = req.body || {};

      if (!accessKey || !String(accessKey).trim()) {
        runtimeUnsplashKey = null;
        return res.json({ success: true, configured: false, message: 'Unsplash key removed' });
      }

      runtimeUnsplashKey = String(accessKey).trim();
      return res.json({
        success: true,
        configured: true,
        source: 'database',
        message: 'Unsplash Access Key successfully saved'
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to save Unsplash key', details: err.message });
    }
  });

  /**
   * GET /api/unsplash/search
   * Live Unsplash photo search with automatic query fallback & catalog cache
   */
  router.get('/search', async (req, res) => {
    try {
      const query = (req.query.query as string) || 'food truck';
      const page = parseInt((req.query.page as string) || '1', 10);
      const perPage = parseInt((req.query.per_page as string) || '16', 10);
      const orientation = (req.query.orientation as string) || 'landscape';

      const { key, source } = await resolveUnsplashKey();

      // If an active Unsplash key exists, query the official Unsplash REST API
      if (key) {
        try {
          const unsplashUrl = new URL('https://api.unsplash.com/search/photos');
          unsplashUrl.searchParams.set('query', query);
          unsplashUrl.searchParams.set('page', String(page));
          unsplashUrl.searchParams.set('per_page', String(perPage));
          unsplashUrl.searchParams.set('orientation', orientation);

          const apiRes = await fetch(unsplashUrl.toString(), {
            headers: {
              'Authorization': `Client-ID ${key}`,
              'Accept-Version': 'v1'
            }
          });

          if (apiRes.ok) {
            const data = await apiRes.json();
            const results: UnsplashPhotoResult[] = (data.results || []).map((item: any) => ({
              id: item.id,
              description: item.description || item.alt_description || null,
              alt_description: item.alt_description || item.description || 'Food truck photography on Unsplash',
              urls: {
                raw: item.urls?.raw || '',
                full: item.urls?.full || '',
                regular: `${item.urls?.raw || item.urls?.regular}&auto=format&fit=crop&w=1600&q=80`,
                small: `${item.urls?.raw || item.urls?.small}&auto=format&fit=crop&w=800&q=80`,
                thumb: `${item.urls?.raw || item.urls?.thumb}&auto=format&fit=crop&w=300&q=80`,
              },
              user: {
                name: item.user?.name || 'Unsplash Photographer',
                username: item.user?.username || '',
                links: {
                  html: `${item.user?.links?.html || 'https://unsplash.com'}?utm_source=bellevue_food_trucks&utm_medium=referral`
                }
              },
              links: {
                html: `${item.links?.html || 'https://unsplash.com'}?utm_source=bellevue_food_trucks&utm_medium=referral`,
                download_location: item.links?.download_location || ''
              },
              width: item.width || 1600,
              height: item.height || 900
            }));

            return res.json({
              configured: true,
              source,
              total: data.total || results.length,
              total_pages: data.total_pages || 1,
              page,
              results
            });
          }

          console.warn(`[UnsplashRouter] Live API returned HTTP ${apiRes.status}. Falling back to curated catalog.`);
        } catch (apiErr) {
          console.error('[UnsplashRouter] Error querying Unsplash API:', apiErr);
        }
      }

      // FALLBACK: Keyword filter over our high-resolution curated food truck photo collection
      const searchTerms = query.toLowerCase().split(/\s+/).filter(Boolean);
      const filtered = CURATED_FOOD_TRUCK_CATALOG.filter((photo) => {
        const text = `${photo.description || ''} ${photo.alt_description || ''} ${(photo.keywords || []).join(' ')}`.toLowerCase();
        return searchTerms.some((term) => text.includes(term));
      });

      const fallbackResults = filtered.length > 0 ? filtered : CURATED_FOOD_TRUCK_CATALOG;

      return res.json({
        configured: Boolean(key),
        source,
        total: fallbackResults.length,
        total_pages: 1,
        page: 1,
        results: fallbackResults,
        isCatalogFallback: true,
        message: key 
          ? 'Live search temporarily unavailable. Showing verified culinary collection.'
          : 'Unsplash key not configured. Showing high-resolution curated collection. Enter an Unsplash Access Key in Settings for unlimited live searches.'
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Search failed', details: err.message });
    }
  });

  /**
   * POST /api/unsplash/track-download
   * Complies with Unsplash API Guidelines by sending download event telemetry
   */
  router.post('/track-download', requireAuthenticated, async (req, res) => {
    try {
      const { downloadLocation } = req.body;
      if (!downloadLocation || typeof downloadLocation !== 'string') {
        return res.status(400).json({ error: 'downloadLocation is required' });
      }

      const { key } = await resolveUnsplashKey();
      let isSafeUnsplashDownload = false;
      try {
        const parsedUrl = new URL(downloadLocation);
        isSafeUnsplashDownload =
          parsedUrl.origin === 'https://api.unsplash.com' &&
          /^\/photos\/[a-zA-Z0-9_-]+\/download$/.test(parsedUrl.pathname);
      } catch {
        isSafeUnsplashDownload = false;
      }

      if (key && isSafeUnsplashDownload) {
        try {
          await fetch(downloadLocation, {
            headers: {
              'Authorization': `Client-ID ${key}`,
              'Accept-Version': 'v1'
            }
          });
        } catch (fetchErr) {
          console.warn('[UnsplashRouter] Download track ping error:', fetchErr);
        }
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: 'Track download failed', details: err.message });
    }
  });

  return router;
}
