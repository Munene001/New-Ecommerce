import { describe, it, expect } from 'vitest';
import { stockLabel } from './stock';

describe('stockLabel', () => {
  it('none or negative → out of stock', () => {
    expect(stockLabel(0)).toEqual({ kind: 'out', text: 'Out of stock' });
    expect(stockLabel(-2)?.kind).toBe('out');
  });
  it('1 to 4 → "less than 5 left", never the exact number', () => {
    expect(stockLabel(1)).toEqual({ kind: 'low', text: 'Less than 5 left' });
    expect(stockLabel(4)).toEqual({ kind: 'low', text: 'Less than 5 left' });
  });
  it('5 or more, or unknown → nothing', () => {
    expect(stockLabel(5)).toBeNull();
    expect(stockLabel(120)).toBeNull();
    expect(stockLabel(null)).toBeNull();
    expect(stockLabel(undefined)).toBeNull();
  });
});
