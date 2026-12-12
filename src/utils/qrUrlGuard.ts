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
