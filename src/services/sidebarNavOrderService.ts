import { doc, getDoc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isQuotaError, isQuotaExhausted, markQuotaExhausted } from './quotaFallbackService';

export const SIDEBAR_NAV_COLLECTION = 'navigation_config';

export type SidebarNavConfigKey =
  | 'admin_sidebar_nav'
  | 'vendor_sidebar_nav'
  | 'location_admin_sidebar_nav';

export interface SidebarNavItemOverride {
  label?: string;
  description?: string;
}

export interface SidebarNavOrderConfig {
  sectionOrder: string[];
  itemOrderBySection: Record<string, string[]>;
  sectionLabels?: Record<string, string>;
  itemOverrides?: Record<string, SidebarNavItemOverride>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface GenericNavItem {
  id: string;
  label?: string;
  description?: string;
  shortDesc?: string;
}

export interface GenericNavSection<TItem extends GenericNavItem = GenericNavItem> {
  sectionKey: string;
  title?: string;
  items: TItem[];
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function logAndWrapFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): Error {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

const LOCAL_CACHE_PREFIX = 'bft_sitewide_sidebar_order_';

function getCacheKey(configKey: SidebarNavConfigKey): string {
  return `${LOCAL_CACHE_PREFIX}${configKey}`;
}

function isValidConfig(data: unknown): data is SidebarNavOrderConfig {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<SidebarNavOrderConfig>;
  return (
    Array.isArray(candidate.sectionOrder) &&
    candidate.itemOrderBySection !== null &&
    typeof candidate.itemOrderBySection === 'object'
  );
}

function sanitizeSectionLabels(raw?: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return clean;
  let count = 0;
  for (const [sectionKey, label] of Object.entries(raw)) {
    if (count >= 64) break;
    if (typeof sectionKey !== 'string' || !sectionKey.trim() || sectionKey.length > 128) continue;
    if (typeof label !== 'string') continue;
    const trimmed = label.trim().slice(0, 80);
    if (trimmed.length > 0) {
      clean[sectionKey] = trimmed;
      count++;
    }
  }
  return clean;
}

function sanitizeItemOverrides(
  raw?: Record<string, SidebarNavItemOverride>
): Record<string, SidebarNavItemOverride> {
  const clean: Record<string, SidebarNavItemOverride> = {};
  if (!raw || typeof raw !== 'object') return clean;
  let count = 0;
  for (const [itemId, override] of Object.entries(raw)) {
    if (count >= 120) break;
    if (typeof itemId !== 'string' || !itemId.trim() || itemId.length > 128) continue;
    if (!override || typeof override !== 'object') continue;
    const entry: SidebarNavItemOverride = {};
    if (typeof override.label === 'string') {
      const trimmedLabel = override.label.trim().slice(0, 80);
      if (trimmedLabel.length > 0) {
        entry.label = trimmedLabel;
      }
    }
    if (typeof override.description === 'string') {
      entry.description = override.description.trim().slice(0, 200);
    }
    if (entry.label !== undefined || entry.description !== undefined) {
      clean[itemId] = entry;
      count++;
    }
  }
  return clean;
}

function sanitizeConfig(config: SidebarNavOrderConfig): SidebarNavOrderConfig {
  const cleanSectionOrder = config.sectionOrder
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= 128)
    .slice(0, 64);

  const cleanItemsBySection: Record<string, string[]> = {};
  for (const [sectionKey, itemIds] of Object.entries(config.itemOrderBySection || {})) {
    if (typeof sectionKey !== 'string' || !sectionKey.trim() || sectionKey.length > 128) continue;
    if (!Array.isArray(itemIds)) continue;
    cleanItemsBySection[sectionKey] = itemIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
      .slice(0, 100);
  }

  return {
    sectionOrder: cleanSectionOrder,
    itemOrderBySection: cleanItemsBySection,
    sectionLabels: sanitizeSectionLabels(config.sectionLabels),
    itemOverrides: sanitizeItemOverrides(config.itemOverrides),
    updatedAt: config.updatedAt || new Date().toISOString(),
    updatedBy: (config.updatedBy || auth.currentUser?.email || 'super_admin').slice(0, 255),
  };
}

/**
 * Non-destructively applies a saved site-wide section/item order AND custom names/descriptions
 * onto canonical default sections. Preserves newly added default sections or items automatically.
 */
export function applySidebarNavOrder<
  TItem extends GenericNavItem,
  TSection extends GenericNavSection<TItem>
>(defaultSections: TSection[], config: SidebarNavOrderConfig | null): TSection[] {
  if (!config || !isValidConfig(config)) {
    return defaultSections;
  }

  const sectionLabels = config.sectionLabels || {};
  const itemOverrides = config.itemOverrides || {};

  const applyItemTextOverrides = (item: TItem): TItem => {
    const override = itemOverrides[item.id];
    if (!override) return item;
    const next: TItem = { ...item };
    if (typeof override.label === 'string' && override.label.trim().length > 0) {
      next.label = override.label;
    }
    if (typeof override.description === 'string') {
      if ('shortDesc' in next) {
        next.shortDesc = override.description;
      }
      if ('description' in next || !('shortDesc' in next)) {
        next.description = override.description;
      }
    }
    return next;
  };

  const sectionByKey = new Map<string, TSection>();
  const itemById = new Map<string, TItem>();

  for (const section of defaultSections) {
    sectionByKey.set(section.sectionKey, section);
    for (const item of section.items) {
      itemById.set(item.id, applyItemTextOverrides(item));
    }
  }

  // 1. Resolve ordered section keys (saved order first, then any newly introduced default sections)
  const orderedSectionKeys: string[] = [];
  const seenSections = new Set<string>();

  for (const key of config.sectionOrder) {
    if (sectionByKey.has(key) && !seenSections.has(key)) {
      orderedSectionKeys.push(key);
      seenSections.add(key);
    }
  }
  for (const section of defaultSections) {
    if (!seenSections.has(section.sectionKey)) {
      orderedSectionKeys.push(section.sectionKey);
      seenSections.add(section.sectionKey);
    }
  }

  // 2. Place items according to saved itemOrderBySection (avoiding duplicates)
  const placedItemIds = new Set<string>();
  const itemsForSection = new Map<string, TItem[]>();

  for (const key of orderedSectionKeys) {
    itemsForSection.set(key, []);
  }

  for (const key of orderedSectionKeys) {
    const savedIds = config.itemOrderBySection?.[key];
    if (!Array.isArray(savedIds)) continue;
    const bucket = itemsForSection.get(key)!;
    for (const itemId of savedIds) {
      const item = itemById.get(itemId);
      if (item && !placedItemIds.has(itemId)) {
        bucket.push(item);
        placedItemIds.add(itemId);
      }
    }
  }

  // 3. Append any remaining default items not listed in saved config into their original default section
  for (const section of defaultSections) {
    const bucket = itemsForSection.get(section.sectionKey);
    if (!bucket) continue;
    for (const item of section.items) {
      if (!placedItemIds.has(item.id)) {
        bucket.push(itemById.get(item.id) || item);
        placedItemIds.add(item.id);
      }
    }
  }

  return orderedSectionKeys.map((key) => {
    const original = sectionByKey.get(key)!;
    const customTitle = sectionLabels[key];
    return {
      ...original,
      ...(typeof customTitle === 'string' && customTitle.trim().length > 0 && 'title' in original
        ? { title: customTitle }
        : {}),
      items: itemsForSection.get(key) || [],
    };
  });
}

/**
 * Extracts a serializable SidebarNavOrderConfig from an ordered array of sections,
 * preserving any existing section name and item label/description overrides.
 */
export function extractSidebarNavOrder<
  TItem extends GenericNavItem,
  TSection extends GenericNavSection<TItem>
>(
  sections: TSection[],
  existingConfig?: SidebarNavOrderConfig | null
): SidebarNavOrderConfig {
  const sectionOrder = sections.map((s) => s.sectionKey);
  const itemOrderBySection: Record<string, string[]> = {};
  for (const section of sections) {
    itemOrderBySection[section.sectionKey] = section.items.map((item) => item.id);
  }
  return {
    sectionOrder,
    itemOrderBySection,
    sectionLabels: existingConfig?.sectionLabels ? { ...existingConfig.sectionLabels } : {},
    itemOverrides: existingConfig?.itemOverrides
      ? Object.fromEntries(
          Object.entries(existingConfig.itemOverrides).map(([k, v]) => [k, { ...v }])
        )
      : {},
    updatedAt: new Date().toISOString(),
    updatedBy: auth.currentUser?.email || 'super_admin',
  };
}

/**
 * Returns a new SidebarNavOrderConfig with an updated custom section title.
 */
export function setSectionLabelInConfig(
  config: SidebarNavOrderConfig,
  sectionKey: string,
  title: string
): SidebarNavOrderConfig {
  const nextLabels = { ...(config.sectionLabels || {}) };
  if (title.trim().length === 0) {
    delete nextLabels[sectionKey];
  } else {
    nextLabels[sectionKey] = title.slice(0, 80);
  }
  return {
    ...config,
    sectionLabels: nextLabels,
  };
}

/**
 * Returns a new SidebarNavOrderConfig with an updated item label and/or description.
 */
export function setItemOverrideInConfig(
  config: SidebarNavOrderConfig,
  itemId: string,
  patch: SidebarNavItemOverride
): SidebarNavOrderConfig {
  const nextOverrides = { ...(config.itemOverrides || {}) };
  const current = nextOverrides[itemId] || {};
  const merged: SidebarNavItemOverride = {
    ...current,
    ...(patch.label !== undefined ? { label: patch.label.slice(0, 80) } : {}),
    ...(patch.description !== undefined ? { description: patch.description.slice(0, 200) } : {}),
  };
  if (merged.label !== undefined && merged.label.trim().length === 0) {
    delete merged.label;
  }
  if (merged.label === undefined && merged.description === undefined) {
    delete nextOverrides[itemId];
  } else {
    nextOverrides[itemId] = merged;
  }
  return {
    ...config,
    itemOverrides: nextOverrides,
  };
}

export const sidebarNavOrderService = {
  getCachedOrder(configKey: SidebarNavConfigKey): SidebarNavOrderConfig | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(getCacheKey(configKey));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return isValidConfig(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  setCachedOrder(configKey: SidebarNavConfigKey, config: SidebarNavOrderConfig | null): void {
    if (typeof localStorage === 'undefined') return;
    try {
      if (config) {
        localStorage.setItem(getCacheKey(configKey), JSON.stringify(config));
      } else {
        localStorage.removeItem(getCacheKey(configKey));
      }
    } catch {
      // ignore storage quota errors
    }
  },

  async getSiteWideOrder(configKey: SidebarNavConfigKey): Promise<SidebarNavOrderConfig | null> {
    const cached = this.getCachedOrder(configKey);
    if (isQuotaExhausted()) return cached;

    const path = `${SIDEBAR_NAV_COLLECTION}/${configKey}`;
    try {
      const docRef = doc(db, SIDEBAR_NAV_COLLECTION, configKey);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        if (isValidConfig(data)) {
          const config: SidebarNavOrderConfig = {
            sectionOrder: data.sectionOrder,
            itemOrderBySection: data.itemOrderBySection,
            sectionLabels: sanitizeSectionLabels(data.sectionLabels),
            itemOverrides: sanitizeItemOverrides(data.itemOverrides),
            updatedAt: data.updatedAt,
            updatedBy: data.updatedBy,
          };
          this.setCachedOrder(configKey, config);
          return config;
        }
      }
      return cached;
    } catch (error) {
      if (isQuotaError(error)) {
        markQuotaExhausted();
        return cached;
      }
      logAndWrapFirestoreError(error, OperationType.GET, path);
      return cached;
    }
  },

  subscribeToSiteWideOrder(
    configKey: SidebarNavConfigKey,
    callback: (config: SidebarNavOrderConfig | null) => void,
    onError?: (error: Error) => void
  ): () => void {
    const cached = this.getCachedOrder(configKey);
    if (cached) {
      callback(cached);
    }

    if (isQuotaExhausted()) {
      return () => {};
    }

    const path = `${SIDEBAR_NAV_COLLECTION}/${configKey}`;
    const docRef = doc(db, SIDEBAR_NAV_COLLECTION, configKey);

    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (isValidConfig(data)) {
            const config: SidebarNavOrderConfig = {
              sectionOrder: data.sectionOrder,
              itemOrderBySection: data.itemOrderBySection,
              sectionLabels: sanitizeSectionLabels(data.sectionLabels),
              itemOverrides: sanitizeItemOverrides(data.itemOverrides),
              updatedAt: data.updatedAt,
              updatedBy: data.updatedBy,
            };
            this.setCachedOrder(configKey, config);
            callback(config);
            return;
          }
        }
        this.setCachedOrder(configKey, null);
        callback(null);
      },
      (error) => {
        if (isQuotaError(error)) {
          markQuotaExhausted();
          callback(this.getCachedOrder(configKey));
          return;
        }
        const wrapped = logAndWrapFirestoreError(error, OperationType.GET, path);
        if (onError) onError(wrapped);
      }
    );
  },

  async saveSiteWideOrder(
    configKey: SidebarNavConfigKey,
    config: SidebarNavOrderConfig
  ): Promise<SidebarNavOrderConfig> {
    const sanitized = sanitizeConfig(config);
    const path = `${SIDEBAR_NAV_COLLECTION}/${configKey}`;

    try {
      const docRef = doc(db, SIDEBAR_NAV_COLLECTION, configKey);
      await setDoc(
        docRef,
        {
          id: configKey,
          brandTitle:
            configKey === 'admin_sidebar_nav'
              ? 'Master Admin Sidebar'
              : configKey === 'vendor_sidebar_nav'
                ? 'Vendor Hub Sidebar'
                : 'Location Admin Sidebar',
          findFoodLabel: 'Sidebar Default Order',
          sectionOrder: sanitized.sectionOrder,
          itemOrderBySection: sanitized.itemOrderBySection,
          sectionLabels: sanitized.sectionLabels || {},
          itemOverrides: sanitized.itemOverrides || {},
          updatedAt: sanitized.updatedAt,
          updatedBy: sanitized.updatedBy,
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      this.setCachedOrder(configKey, sanitized);
      return sanitized;
    } catch (error) {
      if (isQuotaError(error)) {
        markQuotaExhausted();
      }
      throw logAndWrapFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async resetSiteWideOrder(configKey: SidebarNavConfigKey): Promise<void> {
    const path = `${SIDEBAR_NAV_COLLECTION}/${configKey}`;
    try {
      const docRef = doc(db, SIDEBAR_NAV_COLLECTION, configKey);
      await deleteDoc(docRef);
      this.setCachedOrder(configKey, null);
    } catch (error) {
      if (isQuotaError(error)) {
        markQuotaExhausted();
      }
      throw logAndWrapFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
