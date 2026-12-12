/**
 * Firestore Write Optimization & Idempotency Utilities
 * Prevents redundant no-op database writes, guards against repeated seed runs,
 * and tracks dirty state differences before committing mutations.
 */

/**
 * Compares incoming partial updates against existing document data.
 * Returns true only if there are actual substantive changes, avoiding no-op writes.
 */
export function isDocumentDirty<T extends Record<string, any>>(
  existing: T | null | undefined,
  incoming: Partial<T>
): boolean {
  if (!existing) return true;

  for (const [key, val] of Object.entries(incoming)) {
    // Ignore automatic timestamp fields in dirty checking
    if (key === 'updatedAt' || key === 'lastModified') continue;

    const currentVal = (existing as any)[key];
    
    // Treat undefined incoming as non-update
    if (val === undefined) continue;

    // Primitive equality check
    if (typeof val !== 'object' || val === null) {
      if (val !== currentVal) return true;
    } else if (Array.isArray(val)) {
      if (!Array.isArray(currentVal) || val.length !== currentVal.length) return true;
      if (JSON.stringify(val) !== JSON.stringify(currentVal)) return true;
    } else {
      // Nested object comparison
      if (typeof currentVal !== 'object' || currentVal === null) return true;
      if (JSON.stringify(val) !== JSON.stringify(currentVal)) return true;
    }
  }

  return false;
}

/**
 * Session storage guard to prevent repeated seeding / sync routines in the same browser session.
 */
export function hasSeededThisSession(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(`ft_seed_${key}`) === 'true';
  } catch {
    return false;
  }
}

export function markSeededThisSession(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`ft_seed_${key}`, 'true');
  } catch {
    // Ignore storage issues in restricted iframes
  }
}

/**
 * Creates a debounced callback to prevent rapid consecutive writes
 */
export function createDebouncedWriter<T extends (...args: any[]) => any>(
  fn: T,
  delayMs = 600
): (...args: Parameters<T>) => void {
  let timer: NodeJS.Timeout | number | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      fn(...args);
      timer = null;
    }, delayMs);
  };
}
