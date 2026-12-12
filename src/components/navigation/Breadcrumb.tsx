import React, { useEffect, useState, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { getCityCateringData } from '../../data/waCitiesData';
import { truckService } from '../../services/truckService';

export interface BreadcrumbItem {
  label: string;
  href: string;
  isCurrent: boolean;
  position: number;
}

export interface BreadcrumbProps {
  /**
   * Optional custom label overrides for specific path segments or full relative paths.
   * Example: { 'trucks/08a2fb65...': 'Gourminis Gourmet Sliders', 'redmond': 'Redmond Catering' }
   */
  customLabels?: Record<string, string>;
  /**
   * Additional CSS classes to apply to the breadcrumb container
   */
  className?: string;
  /**
   * Whether to display breadcrumbs on the homepage ('/'). Default is false.
   */
  showOnHome?: boolean;
  /**
   * Whether to show the Home icon alongside the Home label. Default is true.
   */
  showHomeIcon?: boolean;
  /**
   * Label for the root breadcrumb item. Default is 'Home'.
   */
  homeLabel?: string;
  /**
   * Custom base URL used for absolute canonical URLs in Schema.org BreadcrumbList.
   * Defaults to window.location.origin or 'https://bellevuefoodtrucks.com'.
   */
  baseUrl?: string;
  /**
   * Whether to inject Schema.org BreadcrumbList JSON-LD script for search engine crawlers.
   * Default is true.
   */
  includeJsonLd?: boolean;
  /**
   * Custom separator node between breadcrumb items.
   */
  separator?: React.ReactNode;
}

// In-memory cache for dynamic truck profile names to prevent redundant queries
const dynamicTruckNameCache = new Map<string, string>();

if (typeof window !== 'undefined') {
  window.addEventListener('app_query_cache_reset', () => {
    dynamicTruckNameCache.clear();
  });
  window.addEventListener('app_logout', () => {
    dynamicTruckNameCache.clear();
  });
}

/**
 * Static route segment to human-friendly SEO label map
 */
const KNOWN_ROUTE_LABELS: Record<string, string> = {
  catering: 'Catering & Events',
  trucks: 'Food Trucks',
  locations: 'Locations & Pods',
  community: 'Community Feed',
  feed: 'Community Feed',
  favorites: 'Favorite Trucks',
  marketplace: 'Marketplace Hub',
  admin: 'Admin Portal',
  portal: 'Vendor Portal',
  analytics: 'SEO & Search Analytics',
  manage: 'Location Management',
  inquire: 'Catering Inquiry',
  view: 'Client Portal',
  quote: 'Catering Quote',
};

/**
 * Helper to transform URL slug into clean Title Case
 * e.g. "tacoma-wa" -> "Tacoma, WA", "corporate-events" -> "Corporate Events"
 */
function formatSlugToTitle(slug: string): string {
  if (!slug) return '';

  // Check for Washington state suffix patterns (e.g., "bellevue-wa")
  if (slug.toLowerCase().endsWith('-wa')) {
    const rawCity = slug.slice(0, -3).replace(/-/g, ' ');
    const capitalCity = rawCity
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    return `${capitalCity}, WA`;
  }

  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Breadcrumb navigation component that dynamically parses current route hierarchy,
 * builds internal crawl links, formats rich labels, and generates Schema.org
 * BreadcrumbList structured data for search engine optimization.
 */
export function Breadcrumb({
  customLabels = {},
  className = '',
  showOnHome = false,
  showHomeIcon = true,
  homeLabel = 'Home',
  baseUrl,
  includeJsonLd = true,
  separator,
}: BreadcrumbProps) {
  const location = useLocation();
  const [resolvedTruckNames, setResolvedTruckNames] = useState<Record<string, string>>({});

  const originUrl = useMemo(() => {
    if (baseUrl) return baseUrl.replace(/\/+$/, '');
    if (typeof window !== 'undefined' && window.location.origin) {
      return window.location.origin.replace(/\/+$/, '');
    }
    return 'https://bellevuefoodtrucks.com';
  }, [baseUrl]);

  // Extract path segments
  const pathSegments = useMemo(() => {
    return location.pathname
      .split('/')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0);
  }, [location.pathname]);

  // If on homepage and showOnHome is false, return null
  const isHome = pathSegments.length === 0;

  // Asynchronously resolve truck names for truck routes if encountered
  useEffect(() => {
    let isMounted = true;

    async function resolveTrucks() {
      // Look for /trucks/:id or /portal/truck/:id
      for (let i = 0; i < pathSegments.length; i++) {
        const seg = pathSegments[i];
        const prevSeg = i > 0 ? pathSegments[i - 1] : '';

        if (prevSeg === 'trucks' || (prevSeg === 'truck' && i > 1 && pathSegments[i - 2] === 'portal')) {
          const truckId = seg;
          if (customLabels[truckId] || resolvedTruckNames[truckId]) continue;

          // Check memory cache first
          if (dynamicTruckNameCache.has(truckId)) {
            const cached = dynamicTruckNameCache.get(truckId)!;
            setResolvedTruckNames((prev) => ({ ...prev, [truckId]: cached }));
            continue;
          }

          // Fetch from Firestore
          try {
            const truck = await truckService.getTruckById(truckId);
            if (truck && truck.name && isMounted) {
              dynamicTruckNameCache.set(truckId, truck.name);
              setResolvedTruckNames((prev) => ({ ...prev, [truckId]: truck.name }));
            }
          } catch (err) {
            console.debug('Breadcrumb: could not resolve truck name for', truckId, err);
          }
        }
      }
    }

    resolveTrucks();

    return () => {
      isMounted = false;
    };
  }, [pathSegments, customLabels]);

  // Build the list of breadcrumb items
  const breadcrumbItems: BreadcrumbItem[] = useMemo(() => {
    const items: BreadcrumbItem[] = [];

    // Root Home Crumb
    items.push({
      label: homeLabel,
      href: '/',
      isCurrent: isHome,
      position: 1,
    });

    let cumulativePath = '';

    pathSegments.forEach((segment, index) => {
      cumulativePath += `/${segment}`;
      const isLast = index === pathSegments.length - 1;
      const prevSegment = index > 0 ? pathSegments[index - 1] : '';

      let label = segment;

      // 1. Direct customLabels lookup
      if (customLabels[cumulativePath.slice(1)]) {
        label = customLabels[cumulativePath.slice(1)];
      } else if (customLabels[segment]) {
        label = customLabels[segment];
      }
      // 2. Dynamic truck profile name
      else if (resolvedTruckNames[segment]) {
        label = resolvedTruckNames[segment];
      }
      // 3. Programmatic city catering landing page (/catering/:city)
      else if (prevSegment === 'catering' && segment !== 'inquire' && segment !== 'view' && segment !== 'quote' && segment !== 'portal') {
        const cityData = getCityCateringData(segment);
        if (cityData && cityData.cityName) {
          label = `${cityData.cityName}, WA`;
        } else {
          label = formatSlugToTitle(segment);
        }
      }
      // 4. Known static route dictionary
      else if (KNOWN_ROUTE_LABELS[segment.toLowerCase()]) {
        label = KNOWN_ROUTE_LABELS[segment.toLowerCase()];
      }
      // 5. Fallback slug transformation
      else {
        // If segment looks like an ID / UUID (e.g. 20+ chars with hyphens/hex), shorten or label politely
        if (/^[0-9a-fA-F-]{20,}$/.test(segment) || /^[a-zA-Z0-9_-]{20,}$/.test(segment)) {
          if (prevSegment === 'trucks' || prevSegment === 'truck') {
            label = 'Food Truck Profile';
          } else if (prevSegment === 'view' || prevSegment === 'portal' || prevSegment === 'quote') {
            label = 'Order Portal';
          } else {
            label = 'Details';
          }
        } else {
          label = formatSlugToTitle(segment);
        }
      }

      items.push({
        label,
        href: cumulativePath,
        isCurrent: isLast,
        position: index + 2,
      });
    });

    return items;
  }, [pathSegments, isHome, homeLabel, customLabels, resolvedTruckNames]);

  // If on homepage and not set to show on home, do not render
  if (isHome && !showOnHome) {
    return null;
  }

  // Schema.org BreadcrumbList JSON-LD definition
  const jsonLdData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems.map((item) => ({
      '@type': 'ListItem',
      position: item.position,
      name: item.label,
      item: `${originUrl}${item.href === '/' ? '' : item.href}`,
    })),
  };

  if (!includeJsonLd) {
    return null;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData) }}
    />
  );
}

export default Breadcrumb;
