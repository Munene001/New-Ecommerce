import { describe, it, expect } from 'vitest';
import { toUpToPercent } from './promotionsServer';
import { upToLabel } from './promotions';

describe('up to % off', () => {
  it('rounds down so it is never overstated', () => {
    expect(toUpToPercent('33.3333')).toBe(33);
    expect(toUpToPercent('49.99')).toBe(49);
    expect(toUpToPercent(50)).toBe(50);
  });
  it('none or under 1% → null', () => {
    expect(toUpToPercent(null)).toBeNull();
    expect(toUpToPercent('0.4')).toBeNull();
  });
  it('label', () => {
    expect(upToLabel({ maxPercentOff: 35 })).toBe('Up to 35% off');
    expect(upToLabel({ maxPercentOff: null })).toBeNull();
  });
});
