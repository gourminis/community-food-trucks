import { resetQueryCache } from '../utils/queryCache';

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined | null>;
  skipCacheBuster?: boolean;
}

/**
 * Appends a dynamic, cryptographically resilient timestamp and entropy parameter
 * to the query string of GET requests. This destroys the browser's ability to pull
 * stale data from internal disk/memory caches, forcing Chrome and Edge to execute
 * identical live database queries.
 */
export const buildCacheBustingUrl = (
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined | null>,
  skipCacheBuster = false
): string => {
  const [basePath, existingQuery] = endpoint.split('?');
  const searchParams = new URLSearchParams(existingQuery || '');

  // Append user-defined parameters
  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        searchParams.set(key, String(val));
      }
    });
  }

  // Inject dynamic cache-buster entropy: high-resolution timestamp + random salt
  if (!skipCacheBuster) {
    const entropy = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    searchParams.set('cb', entropy);
  }

  const queryString = searchParams.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
};

/**
 * Unified Hardened Fetch Client with Cross-Browser Cache Invalidation
 */
export async function apiClient<T = unknown>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGetRequest = method === 'GET';

  // Inject cache buster on GET requests to prevent Edge/Chrome disk caching
  const finalUrl = isGetRequest
    ? buildCacheBustingUrl(endpoint, options.params, options.skipCacheBuster)
    : endpoint;

  const defaultHeaders: HeadersInit = {
    Accept: 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  };

  if (!(options.body instanceof FormData) && !options.headers?.hasOwnProperty('Content-Type')) {
    (defaultHeaders as Record<string, string>)['Content-Type'] = 'application/json';
  }

  const mergedOptions: RequestInit = {
    ...options,
    method,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    // Force native browser fetch engine to bypass disk caches
    cache: 'no-store',
  };

  const response = await fetch(finalUrl, mergedOptions);

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} (${response.statusText}): ${errorBody}`);
  }

  // Handle empty or 204 No Content responses cleanly
  if (response.status === 204) {
    return {} as T;
  }

  return (await response.json()) as T;
}

/**
 * Convenient HTTP method shortcuts
 */
export const api = {
  get: <T = unknown>(endpoint: string, options?: Omit<RequestOptions, 'method'>) =>
    apiClient<T>(endpoint, { ...options, method: 'GET' }),
  post: <T = unknown>(endpoint: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiClient<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T = unknown>(endpoint: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiClient<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  delete: <T = unknown>(endpoint: string, options?: Omit<RequestOptions, 'method'>) =>
    apiClient<T>(endpoint, { ...options, method: 'DELETE' }),
};

/**
 * Hardened Logout & Switch Cache-Purge Script
 * Wipes browser storage layers and resets in-memory query structures to prevent
 * cross-session data leakage and stale cached views.
 */
export function executeHardenedLogout(): void {
  try {
    // 1. Wipe all persisted local and session storage
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }

    // 2. Invalidate and reset application query cache
    resetQueryCache();

    // 3. Clear application-level session cookies if any are client-accessible
    if (typeof document !== 'undefined') {
      const cookies = document.cookie.split(';');
      for (let i = 0; i < cookies.length; i++) {
        const cookie = cookies[i];
        const eqPos = cookie.indexOf('=');
        const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      }
    }

    // 4. Dispatch cross-component broadcast events to force state tree teardown
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app_cache_purged'));
      window.dispatchEvent(new CustomEvent('app_logout'));
      window.dispatchEvent(new CustomEvent('bft_favorites_changed'));
    }
  } catch (error) {
    console.error('[CachePurge] Exception during hardened session wipe:', error);
  }
}

export default api;
