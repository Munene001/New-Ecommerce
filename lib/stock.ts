// lib/stock.ts
// Stock labels for the promotion strip's product cards.
// Variable products pass the total stock across their variants.

/** Fewer than this many in stock → "Less than 5 left" (the exact number is not shown). */
export const LOW_STOCK = 5;

export type StockLabel =
  | { kind: 'out'; text: string }
  | { kind: 'low'; text: string }
  | null;

export function stockLabel(stock: number | null | undefined): StockLabel {
  if (stock === null || stock === undefined || !Number.isFinite(Number(stock))) return null;
  const n = Math.floor(Number(stock));
  if (n <= 0) return { kind: 'out', text: 'Out of stock' };
  if (n < LOW_STOCK) return { kind: 'low', text: `Less than ${LOW_STOCK} left` };
  return null;
}
