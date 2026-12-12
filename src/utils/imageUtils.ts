export function resizeImageFile(file: File, maxWidth = 800, maxHeight = 800, quality = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        
        ctx.drawImage(img, 0, 0, width, height);
        
        // Compress for Firestore safety
        resolve(canvas.toDataURL('image/jpeg', quality)); 
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

/**
 * Appends a cache-busting timestamp or UUID to an image URL.
 * Handles:
 * - Firebase Storage URLs (e.g. preserves existing tokens, alt=media params)
 * - Cloud CDN / S3 / Unsplash / external storage URLs
 * - Relative URLs (e.g. /assets/...)
 * - Safely preserves data: and blob: URLs without modification
 * - Idempotently replaces existing cache-buster query params (?t=... / &t=...) rather than stacking them
 *
 * @param url The image URL to bust cache for
 * @param cacheKey Optional specific timestamp, UUID, or version string. If omitted, generates a fresh timestamp/UUID.
 */
export function addCacheBuster(
  url: string | null | undefined,
  cacheKey?: string | number | null
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Data URIs and blob URIs do not use browser HTTP caches and shouldn't have params appended
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const val = (cacheKey !== undefined && cacheKey !== null && String(cacheKey).trim() !== '')
    ? String(cacheKey).trim()
    : (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : String(Date.now()));

  try {
    const isRelative = !trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('//');
    const dummyOrigin = 'http://dummy.local';
    const parsed = new URL(trimmed, dummyOrigin);

    // Set or replace 't' query parameter
    parsed.searchParams.set('t', val);

    if (isRelative) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
    return parsed.toString();
  } catch {
    // Fallback regex replacement if URL constructor fails
    const cleanUrl = trimmed.replace(/([?&])(t|v|cb|_)=[a-zA-Z0-9_.-]+(&|$)/g, '$1').replace(/[?&]$/, '');
    const separator = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${separator}t=${encodeURIComponent(val)}`;
  }
}

/**
 * Alias for addCacheBuster
 */
export const appendCacheBuster = addCacheBuster;

/**
 * Creates a unique cache-busted URL using a timestamp or UUID specifically when an image asset is updated.
 */
export function createCacheBustedUrl(
  url: string | null | undefined, 
  mode: 'timestamp' | 'uuid' = 'timestamp'
): string {
  const key = mode === 'uuid' && typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : String(Date.now());
  return addCacheBuster(url, key);
}
