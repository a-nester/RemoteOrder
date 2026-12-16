import AsyncStorage from '@react-native-async-storage/async-storage';
import { Product } from '../types/product';

const ALLOWED_CATEGORIES_KEY = '@org_allowed_categories';

type Listener = (categories: string[] | null) => void;

let memoryAllowedCategories: string[] | null | undefined = undefined;
let memoryActiveOrgId: string | null = null;
const listeners = new Set<Listener>();

/**
 * Safely normalizes `organization.categories` from any server representation
 * (string[], JSON string, comma-separated string, or null/undefined).
 *
 * Returns:
 *  - `null` if categories are not configured (meaning: show all products)
 *  - `string[]` (possibly empty) if categories are explicitly configured
 */
export function normalizeAllowedCategories(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null;

  if (Array.isArray(raw)) {
    return raw.map((c) => String(c).trim()).filter(Boolean);
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed === null) return null;
      if (Array.isArray(parsed)) {
        return parsed.map((c) => String(c).trim()).filter(Boolean);
      }
    } catch {
      return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  return null;
}

export function getActiveOrgIdSync(): string | null {
  return memoryActiveOrgId;
}

export function setActiveOrgIdSync(id: string | null): void {
  memoryActiveOrgId = id;
}

export function getCachedAllowedCategoriesSync(): string[] | null | undefined {
  return memoryAllowedCategories;
}

export async function loadCachedAllowedCategories(): Promise<string[] | null | undefined> {
  if (memoryAllowedCategories !== undefined) {
    return memoryAllowedCategories;
  }
  try {
    const raw = await AsyncStorage.getItem(ALLOWED_CATEGORIES_KEY);
    if (raw === null) return undefined;
    const parsed = JSON.parse(raw);
    memoryAllowedCategories = normalizeAllowedCategories(parsed);
    return memoryAllowedCategories;
  } catch {
    return undefined;
  }
}

export async function setCachedAllowedCategories(categories: string[] | null): Promise<void> {
  memoryAllowedCategories = categories;
  listeners.forEach((cb) => cb(categories));
  try {
    await AsyncStorage.setItem(ALLOWED_CATEGORIES_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage failures
  }
}

export function subscribeAllowedCategories(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Checks whether a single product category is allowed by the organization settings.
 * - `allowedCategories === null`: no restriction -> always true
 * - `allowedCategories` is an array: product MUST have a non-empty category matching one of the allowed categories (case-insensitive, trimmed).
 */
export function isCategoryAllowed(
  category: string | null | undefined,
  allowedCategories: string[] | null | undefined
): boolean {
  if (allowedCategories === null || allowedCategories === undefined) {
    return true;
  }
  const cat = (category || '').trim().toLowerCase();
  if (!cat) return false;
  return allowedCategories.some((allowed) => allowed.trim().toLowerCase() === cat);
}

/**
 * Filters a list of products by allowed categories (and excludes deleted products).
 */
export function filterProductsByAllowedCategories(
  products: Product[],
  allowedCategories: string[] | null | undefined
): Product[] {
  if (allowedCategories === null || allowedCategories === undefined) {
    return products.filter((p) => !p.isDeleted);
  }
  const allowedSet = new Set(allowedCategories.map((c) => c.trim().toLowerCase()));
  return products.filter((p) => {
    if (p.isDeleted) return false;
    const cat = (p.category || '').trim().toLowerCase();
    if (!cat) return false;
    return allowedSet.has(cat);
  });
}

/**
 * Extracts unique allowed category names from products, ordered by `allowedCategories`
 * (when configured) and then alphabetically.
 */
export function getAllowedCategoryList(
  products: Product[],
  allowedCategories: string[] | null | undefined
): string[] {
  const presentMap = new Map<string, string>();
  products.forEach((p) => {
    if (p.isDeleted) return;
    const trimmed = (p.category || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!presentMap.has(key)) {
      presentMap.set(key, trimmed);
    }
  });

  if (allowedCategories === null || allowedCategories === undefined) {
    return Array.from(presentMap.values()).sort((a, b) => a.localeCompare(b));
  }

  const ordered: string[] = [];
  const seen = new Set<string>();
  allowedCategories.forEach((allowed) => {
    const key = allowed.trim().toLowerCase();
    if (presentMap.has(key) && !seen.has(key)) {
      ordered.push(presentMap.get(key)!);
      seen.add(key);
    }
  });
  return ordered;
}

export interface ProductCategorySection {
  title: string;
  count: number;
  data: Product[];
}

/**
 * Groups products by category, ordering groups by `allowedCategories` (if provided)
 * then alphabetically, and sorting items within each group by name.
 */
export function groupProductsByCategory(
  products: Product[],
  allowedCategories?: string[] | null,
  collapsedCategories?: Set<string>
): ProductCategorySection[] {
  const groups: Record<string, Product[]> = {};
  products.forEach((p) => {
    const cat = (p.category || '').trim() || 'Без категорії';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(p);
  });

  const allowedOrder = Array.isArray(allowedCategories)
    ? allowedCategories.map((c) => c.trim().toLowerCase())
    : null;

  const sortedKeys = Object.keys(groups).sort((a, b) => {
    if (allowedOrder && allowedOrder.length > 0) {
      const idxA = allowedOrder.indexOf(a.toLowerCase());
      const idxB = allowedOrder.indexOf(b.toLowerCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
    }
    return a.localeCompare(b);
  });

  return sortedKeys.map((title) => {
    const sortedItems = groups[title].sort((a, b) => a.name.localeCompare(b.name));
    const isCollapsed = collapsedCategories ? collapsedCategories.has(title) : false;
    return {
      title,
      count: sortedItems.length,
      data: isCollapsed ? [] : sortedItems,
    };
  });
}
