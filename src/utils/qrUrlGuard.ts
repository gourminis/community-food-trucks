/**
 * Public-Only QR Code URL Guard
 *
 * Enforces the platform policy that NO QR code may ever link or redirect to a
 * login-protected, admin, owner, foodie account, billing, or private client
 * vault area of the website. All QR codes must resolve cleanly for
 * unauthenticated guests without requiring a login.
 */

export const PROTECTED_QR_PATH_PREFIXES: readonly string[] = [
  '/admin',
  '/portal',
  '/owner',
  '/profile',
  '/foodie',
  '/foodie-profile',
  '/dashboard',
  '/favorites',
  '/messenger',
  '/locations/manage',
  '/locations/dashboard',
  '/billing',
  '/qr-studio',
  '/label-studio',
  '/m/portal',
  '/catering/view',
  '/catering/portal',
  '/catering/quote',
  '/auth',
  '/login',
  '/signup',
  '/signin',
];

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

const PLATFORM_HOST_PATTERNS = [
  'communityfoodtrucks.com',
  'www.communityfoodtrucks.com',
  'bellevuefoodtrucks.com',
  'www.bellevuefoodtrucks.com',
  'localhost',
  '127.0.0.1',
];

const LAST_LIVE_ORIGIN_STORAGE_KEY = 'cft_last_live_custom_origin';
export const DEFAULT_PUBLIC_QR_ORIGIN = 'https://www.communityfoodtrucks.com';

const EPHEMERAL_HOST_SUFFIXES = [
  '.web.app',
  '.firebaseapp.com',
  '.run.app',
  '.vercel.app',
  '.netlify.app',
  '.pages.dev',
  '.ngrok.io',
  '.ngrok-free.app',
];

/**
 * Returns true if the hostname is a local dev server, raw IP, or ephemeral preview host
 * (such as Firebase Hosting preview channels that expire in 7 days).
 */
export function isEphemeralOrLocalHost(hostname: string): boolean {
  const host = (hostname || '').trim().toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1') {
    return true;
  }
  // Raw IPv4 addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return true;
  }
  return EPHEMERAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function parseCleanOrigin(candidate?: string | null): string | null {
  const trimmed = (candidate || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the permanent, scannable public origin for QR codes and scan tracking links:
 * 1. If the browser is currently on a real custom domain (e.g. communityfoodtrucks.com or any
 *    future custom domain), uses `window.location.origin` automatically and remembers it.
 * 2. If on a temporary preview link (`*.web.app`, `*.firebaseapp.com`) or `localhost`,
 *    automatically falls back to `VITE_PUBLIC_SITE_URL`, the last visited live custom domain,
 *    or `https://www.communityfoodtrucks.com` — so printed QR codes never expire.
 */
export function getPublicQrOrigin(preferredBaseUrl?: string | null): string {
  // 1. Respect an explicit non-ephemeral override if provided
  const preferredOrigin = parseCleanOrigin(preferredBaseUrl);
  if (preferredOrigin) {
    try {
      const parsed = new URL(preferredOrigin);
      if (!isEphemeralOrLocalHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }

  // 2. Automatically use the current live custom domain whenever not on preview/localhost
  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      const current = new URL(window.location.origin);
      if (!isEphemeralOrLocalHost(current.hostname)) {
        try {
          window.localStorage.setItem(LAST_LIVE_ORIGIN_STORAGE_KEY, current.origin);
        } catch {
          // ignore storage restrictions
        }
        return current.origin;
      }
    } catch {
      // fall through
    }
  }

  // 3. Configured production domain via Vite environment variable (great for remixes)
  const envOrigin = parseCleanOrigin(
    (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_PUBLIC_SITE_URL : '') || ''
  );
  if (envOrigin) {
    try {
      const parsed = new URL(envOrigin);
      if (!isEphemeralOrLocalHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }

  // 4. Last real custom domain visited in this browser (automatically adapts if domain changes)
  if (typeof window !== 'undefined') {
    try {
      const storedOrigin = parseCleanOrigin(window.localStorage.getItem(LAST_LIVE_ORIGIN_STORAGE_KEY));
      if (storedOrigin) {
        const parsed = new URL(storedOrigin);
        if (!isEphemeralOrLocalHost(parsed.hostname)) {
          return parsed.origin;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // 5. Default production domain fallback
  return DEFAULT_PUBLIC_QR_ORIGIN;
}

/**
 * Rewrites any ephemeral preview/localhost URL (including nested `dest=` tracking params)
 * to the resolved permanent public origin so old saved QR configs never point to expired links.
 */
export function rewriteEphemeralQrUrl(rawUrl: string, preferredBaseUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const liveOrigin = getPublicQrOrigin(preferredBaseUrl);
    let updated = parsed;

    if (isEphemeralOrLocalHost(parsed.hostname)) {
      updated = new URL(`${liveOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`);
    }

    const nestedDest = updated.searchParams.get('dest');
    if (nestedDest && /^https?:\/\//i.test(nestedDest)) {
      const rewrittenDest = rewriteEphemeralQrUrl(nestedDest, liveOrigin);
      if (rewrittenDest !== nestedDest) {
        updated.searchParams.set('dest', rewrittenDest);
      }
    }

    return updated.toString();
  } catch {
    return trimmed;
  }
}

function isSameAppOrigin(parsed: URL): boolean {
  if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
    return true;
  }
  const host = parsed.hostname.toLowerCase();
  if (PLATFORM_HOST_PATTERNS.includes(host)) return true;
  if (host.endsWith('.run.app') || host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) {
    return true;
  }
  return false;
}

function normalizePathname(rawPath: string): string {
  const clean = (rawPath || '/').split('#')[0].split('?')[0].trim().toLowerCase();
  if (!clean.startsWith('/')) return `/${clean}`;
  return clean.replace(/\/+/g, '/');
}

export function isProtectedSitePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return PROTECTED_QR_PATH_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

/**
 * Checks whether a candidate QR destination URL points to a protected area of
 * the site or uses an unsafe protocol (e.g., javascript:, data:).
 */
export function getProtectedQrUrlError(rawUrl?: string | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  // Reject control characters or whitespace-smuggled protocols
  const collapsed = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (
    collapsed.startsWith('javascript:') ||
    collapsed.startsWith('data:') ||
    collapsed.startsWith('vbscript:') ||
    collapsed.startsWith('file:')
  ) {
    return 'Unsafe URL protocol is not allowed in QR codes.';
  }

  // Relative internal path
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return 'Protocol-relative URLs are not allowed in QR codes. Use a full https:// URL or public page path.';
    }
    if (isProtectedSitePath(trimmed)) {
      return 'QR codes cannot link to protected or login-required areas of the website.';
    }
    // Also inspect nested /qr/scan?dest=... or /qr?redirect=...
    try {
      const dummy = new URL(trimmed, 'https://www.communityfoodtrucks.com');
      const nestedDest = dummy.searchParams.get('dest') || dummy.searchParams.get('redirect');
      if (nestedDest) {
        const nestedErr = getProtectedQrUrlError(decodeURIComponent(nestedDest));
        if (nestedErr) return nestedErr;
      }
    } catch {
      // ignore parse errors for relative paths
    }
    return null;
  }

  // mailto: / tel: are safe public contact links
  if (trimmed.toLowerCase().startsWith('mailto:') || trimmed.toLowerCase().startsWith('tel:')) {
    return null;
  }

  // Full URL or bare domain
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!SAFE_PROTOCOLS.has(parsed.protocol)) {
      return 'QR codes must use http://, https://, mailto:, tel:, or a public site path.';
    }

    if (isSameAppOrigin(parsed)) {
      if (isProtectedSitePath(parsed.pathname)) {
        return 'QR codes cannot link to protected or login-required areas of the website.';
      }
      const nestedDest = parsed.searchParams.get('dest') || parsed.searchParams.get('redirect');
      if (nestedDest) {
        const nestedErr = getProtectedQrUrlError(decodeURIComponent(nestedDest));
        if (nestedErr) return nestedErr;
      }
    }
    return null;
  } catch {
    return 'Please enter a valid public URL (e.g., https://example.com or /trucks/...).';
  }
}

export function isProtectedQrUrl(rawUrl?: string | null): boolean {
  return getProtectedQrUrlError(rawUrl) !== null;
}

/**
 * Normalizes a QR destination URL and guarantees it never targets a protected
 * route or unsafe scheme. Falls back safely to `fallbackPublicUrl`.
 */
export function sanitizePublicQrUrl(
  rawUrl: string | undefined | null,
  fallbackPublicUrl: string
): { url: string; blocked: boolean; reason?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { url: fallbackPublicUrl, blocked: false };
  }

  const err = getProtectedQrUrlError(trimmed);
  if (err) {
    return { url: fallbackPublicUrl, blocked: true, reason: err };
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.toLowerCase().startsWith('mailto:') ||
    trimmed.toLowerCase().startsWith('tel:')
  ) {
    return { url: trimmed, blocked: false };
  }

  return { url: `https://${trimmed}`, blocked: false };
}
