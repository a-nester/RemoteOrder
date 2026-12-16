import { Realization, RealizationItem } from '../types/realization';

export const VAT_RATE = 0.2;
export const VAT_MULTIPLIER = 1.2;

export function round2(val: number): number {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function priceNoVatToWithVat(priceNoVat: number): number {
  return round2(Number(priceNoVat || 0) * VAT_MULTIPLIER);
}

export function priceWithVatToNoVat(priceWithVat: number): number {
  return round2(Number(priceWithVat || 0) / VAT_MULTIPLIER);
}

export interface NetVatItemInput {
  quantity: number;
  price: number;
}

export interface NetVatItemComputed {
  quantity: number;
  priceNoVat: number;
  priceWithVat: number;
  totalNoVat: number;
  totalWithVat: number;
}

export function calculateVatDocumentTotals<T extends NetVatItemInput>(items: T[]): {
  items: Array<T & NetVatItemComputed>;
  totalWithoutVat: number;
  vatAmount: number;
  totalWithVat: number;
} {
  const computed = items.map((item) => {
    const qty = Number(item.quantity || 0);
    const priceNoVat = round2(Number(item.price || 0));
    const priceWithVat = priceNoVatToWithVat(priceNoVat);
    const totalNoVat = round2(qty * priceNoVat);
    const totalWithVat = round2(totalNoVat * VAT_MULTIPLIER);
    return {
      ...item,
      quantity: qty,
      priceNoVat,
      priceWithVat,
      totalNoVat,
      totalWithVat,
    };
  });

  const totalWithoutVat = round2(computed.reduce((sum, it) => sum + it.totalNoVat, 0));
  const vatAmount = round2(totalWithoutVat * VAT_RATE);
  const totalWithVat = round2(totalWithoutVat + vatAmount);

  if (computed.length > 0) {
    const rawWithVatSum = round2(computed.reduce((sum, it) => sum + it.totalWithVat, 0));
    const diff = round2(totalWithVat - rawWithVatSum);
    if (Math.abs(diff) >= 0.005) {
      let maxIdx = 0;
      for (let i = 1; i < computed.length; i++) {
        if (computed[i].totalNoVat > computed[maxIdx].totalNoVat) {
          maxIdx = i;
        }
      }
      computed[maxIdx].totalWithVat = round2(computed[maxIdx].totalWithVat + diff);
    }
  }

  return {
    items: computed,
    totalWithoutVat,
    vatAmount,
    totalWithVat,
  };
}

export function getRealizationVatBreakdown(realization: Realization): {
  isNetVatMode: boolean;
  lines: Array<{
    item: RealizationItem;
    qty: number;
    priceNoVat: number;
    priceWithVat: number;
    sumNoVat: number;
    sumWithVat: number;
  }>;
  totalWithoutVat: number;
  vatAmount: number;
  totalWithVat: number;
} {
  const items = realization.items || [];
  const isNetVatMode = realization.priceIncludesVat === false;

  if (isNetVatMode) {
    const lines = items.map((item) => {
      const qty = Number(item.quantity || 0);
      const priceNoVat = round2(Number(item.priceNoVat ?? item.price ?? 0));
      const priceWithVat = priceNoVatToWithVat(priceNoVat);
      const sumNoVat =
        item.totalNoVat !== undefined && item.totalNoVat !== null
          ? round2(Number(item.totalNoVat))
          : round2(qty * priceNoVat);
      const sumWithVat =
        item.total !== undefined && item.total !== null
          ? round2(Number(item.total))
          : round2(sumNoVat * VAT_MULTIPLIER);
      return { item, qty, priceNoVat, priceWithVat, sumNoVat, sumWithVat };
    });

    const totalWithoutVat = round2(lines.reduce((s, l) => s + l.sumNoVat, 0));
    const vatAmount = round2(totalWithoutVat * VAT_RATE);
    const totalWithVat = round2(totalWithoutVat + vatAmount);

    return { isNetVatMode: true, lines, totalWithoutVat, vatAmount, totalWithVat };
  }

  const lines = items.map((item) => {
    const qty = Number(item.quantity || 0);
    const priceWithVat = Number(item.price || 0);
    const sumWithVat = Number(item.total || 0);
    return {
      item,
      qty,
      priceNoVat: priceWithVat / VAT_MULTIPLIER,
      priceWithVat,
      sumNoVat: sumWithVat / VAT_MULTIPLIER,
      sumWithVat,
    };
  });

  const totalWithVat = Number(realization.amount || 0);
  const totalWithoutVat = round2(totalWithVat / VAT_MULTIPLIER);
  const vatAmount = round2(totalWithVat - totalWithoutVat);

  return { isNetVatMode: false, lines, totalWithoutVat, vatAmount, totalWithVat };
}
