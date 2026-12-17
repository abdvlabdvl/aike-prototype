import { describe, expect, it } from 'vitest';
import { PRICES } from '../config/pilot';
import { isValidOperatorPrice, lookupPrice } from './price';

describe('price lookup', () => {
  it('charges the same-LGA price inside one LGA', () => {
    expect(lookupPrice('gwale', 'gwale')).toEqual({ kind: 'fixed', amount: PRICES.sameLga });
    expect(PRICES.sameLga).toBe(1000);
  });

  it('charges the between-LGA price for two different LGAs (S1: Gwale to Nassarawa)', () => {
    expect(lookupPrice('gwale', 'nassarawa')).toEqual({ kind: 'fixed', amount: 1500 });
    expect(lookupPrice('nassarawa', 'gwale')).toEqual({ kind: 'fixed', amount: 1500 });
  });

  it('asks an operator when either end is Dawakin Kudu or Not sure (S2)', () => {
    expect(lookupPrice('dawakin_kudu', 'gwale')).toEqual({ kind: 'operator' });
    expect(lookupPrice('fagge', 'dawakin_kudu')).toEqual({ kind: 'operator' });
    expect(lookupPrice('not_sure', 'fagge')).toEqual({ kind: 'operator' });
    expect(lookupPrice('dala', 'not_sure')).toEqual({ kind: 'operator' });
    expect(lookupPrice('dawakin_kudu', 'dawakin_kudu')).toEqual({ kind: 'operator' });
  });

  it('only accepts whole operator prices inside the limits', () => {
    expect(isValidOperatorPrice(2000)).toBe(true);
    expect(isValidOperatorPrice(PRICES.operatorMin - 1)).toBe(false);
    expect(isValidOperatorPrice(PRICES.operatorMax + 1)).toBe(false);
    expect(isValidOperatorPrice(1500.5)).toBe(false);
    expect(isValidOperatorPrice(Number.NaN)).toBe(false);
  });
});
