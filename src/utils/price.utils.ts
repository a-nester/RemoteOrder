import { Product } from '../types/product';
import { ActiveClientDiscount } from '../types/clientPriceDocument';

export interface EffectivePriceResult {
  price: number;
  basePrice: number;
  discountPercent: number;
  isPriceMissing: boolean;
}

export function getEffectiveProductPrice(
  product: Product,
  priceSlug: string,
  discountsMap: Record<string, ActiveClientDiscount | number> = {}
): EffectivePriceResult {
  const pricesObj = product.prices || {};
  const rawSlug = pricesObj[priceSlug];
  const hasSlugPrice =
    rawSlug !== undefined && rawSlug !== null && rawSlug !== ('' as any) && !Number.isNaN(Number(rawSlug));
  const rawFallback = pricesObj.standard;
  const hasFallbackPrice =
    rawFallback !== undefined &&
    rawFallback !== null &&
    rawFallback !== ('' as any) &&
    !Number.isNaN(Number(rawFallback));

  const isPriceMissing = !hasSlugPrice && !hasFallbackPrice;
  const basePrice = hasSlugPrice
    ? Number(rawSlug)
    : hasFallbackPrice
    ? Number(rawFallback)
    : 0;

  const pid = String(product.id);
  const discEntry =
    discountsMap[pid] ??
    discountsMap[pid.toLowerCase()] ??
    discountsMap[product.id];

  let discountPercent = 0;
  let roundingMethod: 'UP' | 'DOWN' = 'UP';
  let roundingValue = 0;

  if (typeof discEntry === 'number') {
    discountPercent = discEntry;
  } else if (discEntry && typeof discEntry === 'object') {
    discountPercent = Number(discEntry.discountPercent || 0);
    roundingMethod = discEntry.roundingMethod === 'DOWN' ? 'DOWN' : 'UP';
    roundingValue = Number(discEntry.roundingValue || 0);
  }

  let calculatedPrice = basePrice;

  if (!isPriceMissing && discountPercent !== 0) {
    const raw = basePrice * ((100 - discountPercent) / 100);
    if (roundingValue > 0) {
      calculatedPrice =
        roundingMethod === 'DOWN'
          ? Math.floor(raw / roundingValue) * roundingValue
          : Math.ceil(raw / roundingValue) * roundingValue;
    } else {
      calculatedPrice =
        roundingMethod === 'DOWN'
          ? Math.floor(raw * 100) / 100
          : Math.ceil(raw * 100) / 100;
    }
    calculatedPrice = Math.round(calculatedPrice * 100) / 100;
  }

  return {
    price: calculatedPrice,
    basePrice,
    discountPercent,
    isPriceMissing,
  };
}

export function formatMoney(val: number | string | undefined | null, currency = '₴'): string {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return `0.00${currency ? ` ${currency}` : ''}`;
  const formatted = num.toLocaleString('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${formatted} ${currency}` : formatted;
}

export function formatDate(dateStr?: string | number | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string | number | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
