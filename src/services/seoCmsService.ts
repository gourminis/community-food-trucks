import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  onSnapshot 
} from 'firebase/firestore';
import { db } from '../firebase';

export interface PageSeoMetadata {
  id: string; // e.g. "route_home", "route_trucks"
  route: string; // e.g. "/", "/trucks", "/locations", "/catering", "/community"
  pageName: string;
  titleTag: string;
  metaDescription: string;
  ogImage: string;
  keywords: string[];
  canonicalUrl: string;
  jsonLdSchema: string;
  updatedAt?: string;
  updatedBy?: string;
}

const COLLECTION_NAME = 'site_seo_metadata';

export const DEFAULT_SEO_PAGES: PageSeoMetadata[] = [
  {
    id: 'route_home',
    route: '/',
    pageName: 'Home Page',
    titleTag: "Community Food Trucks – Daily Food Truck Schedules, Locations & Catering Request for Events",
    metaDescription: "Discover live daily food truck locations, view menus, track real-time stops, and book top-rated food trucks across Seattle, Bellevue and King County, WA.",
    ogImage: "https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?auto=format&fit=crop&w=1200&q=80",
    keywords: ["Community Food Trucks", "Seattle food trucks", "Bellevue food trucks", "King County food trucks", "food truck schedule", "food truck catering"],
    canonicalUrl: "https://www.communityfoodtrucks.com/",
    jsonLdSchema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "Community Food Trucks",
      "url": "https://www.communityfoodtrucks.com",
      "applicationCategory": "LifestyleApplication",
      "operatingSystem": "All",
      "description": "Discover live daily food truck locations, view menus, track real-time stops, and book top-rated food trucks across Seattle, Bellevue and King County, WA."
    }, null, 2)
  },
  {
    id: 'route_trucks',
    route: '/trucks',
    pageName: 'Food Trucks Directory',
    titleTag: "Bellevue Food Truck Directory – Cuisines, Menus & Verified Reviews",
    metaDescription: "Browse all certified mobile food trucks operating in Bellevue and the Greater Seattle area. Filter by cuisine, dietary options, and King County health ratings.",
    ogImage: "https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?auto=format&fit=crop&w=1200&q=80",
    keywords: ["Bellevue food truck directory", "taco trucks Bellevue", "BBQ food trucks", "Seattle food vendors"],
    canonicalUrl: "https://www.communityfoodtrucks.com/trucks",
    jsonLdSchema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "ItemList",
      "name": "Bellevue Certified Food Truck Directory",
      "itemListOrder": "https://schema.org/ItemListOrderDescending",
      "numberOfItems": 25
    }, null, 2)
  },
  {
    id: 'route_locations',
    route: '/locations',
    pageName: 'Locations & Hubs',
    titleTag: "Bellevue Food Truck Hub Locations – Tech Campuses & Public Parks",
    metaDescription: "Explore physical food truck parking hubs across Bellevue, Redmond, Kirkland, and Seattle. View active shift bookings, operating hours, and map directions.",
    ogImage: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80",
    keywords: ["Bellevue food truck spots", "office park food trucks", "Bellevue Downtown Park food trucks"],
    canonicalUrl: "https://www.communityfoodtrucks.com/locations",
    jsonLdSchema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Place",
      "name": "Bellevue Food Truck Hub Directory",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Bellevue",
        "addressRegion": "WA",
        "addressCountry": "US"
      }
    }, null, 2)
  },
  {
    id: 'route_catering',
    route: '/catering',
    pageName: 'Catering Exchange',
    titleTag: "Food Truck Catering Bellevue – Instant Quotes & Corporate Event Packages",
    metaDescription: "Book top-rated food trucks for corporate lunches, weddings, and private events in Bellevue & Seattle. Submit one event brief to receive custom proposals.",
    ogImage: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80",
    keywords: ["food truck catering Bellevue", "corporate food truck catering", "wedding food truck Seattle"],
    canonicalUrl: "https://www.communityfoodtrucks.com/catering",
    jsonLdSchema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Service",
      "serviceType": "Food Truck Catering & Event Hospitality",
      "provider": {
        "@type": "Organization",
        "name": "Bellevue Food Truck Network"
      },
      "areaServed": "Washington State"
    }, null, 2)
  },
  {
    id: 'route_community',
    route: '/community',
    pageName: 'Community Feed',
    titleTag: "Bellevue Foodie Community – Live Photos, Specials & Customer Ratings",
    metaDescription: "Join the Bellevue foodie community! Share real-time food truck photos, check daily menu specials, rate local dishes, and connect with fellow street food lovers.",
    ogImage: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80",
    keywords: ["Bellevue foodie community", "food truck photos", "street food reviews Bellevue"],
    canonicalUrl: "https://www.communityfoodtrucks.com/community",
    jsonLdSchema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SocialMediaPosting",
      "headline": "Bellevue Foodie Community Live Feed",
      "publisher": {
        "@type": "Organization",
        "name": "Bellevue Food Trucks"
      }
    }, null, 2)
  }
];

export const seoCmsService = {
  // Fetch all page SEO metadata entries
  async getAllSeoPages(): Promise<PageSeoMetadata[]> {
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      if (snap.empty) {
        // Bootstrap default entries in Firestore
        await Promise.all(
          DEFAULT_SEO_PAGES.map(page => 
            setDoc(doc(db, COLLECTION_NAME, page.id), {
              ...page,
              updatedAt: new Date().toISOString()
            })
          )
        );
        return DEFAULT_SEO_PAGES;
      }
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as PageSeoMetadata));
    } catch (err) {
      console.warn('Failed to fetch SEO metadata from Firestore, using fallbacks:', err);
      return DEFAULT_SEO_PAGES;
    }
  },

  // Save or update an SEO entry
  async saveSeoPage(data: Partial<PageSeoMetadata> & { id: string }): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, data.id);
    const updatedData = {
      ...data,
      updatedAt: new Date().toISOString()
    };
    await setDoc(docRef, updatedData, { merge: true });
  },

  // Subscribe to real-time changes
  subscribeSeoPages(callback: (pages: PageSeoMetadata[]) => void) {
    return onSnapshot(collection(db, COLLECTION_NAME), (snap) => {
      if (snap.empty) {
        callback(DEFAULT_SEO_PAGES);
      } else {
        const pages = snap.docs.map(d => ({ id: d.id, ...d.data() } as PageSeoMetadata));
        callback(pages);
      }
    }, (err) => {
      console.warn('SEO metadata snapshot error, serving defaults:', err);
      callback(DEFAULT_SEO_PAGES);
    });
  }
};
