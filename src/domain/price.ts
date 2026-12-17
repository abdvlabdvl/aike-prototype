import { PRICES, type LgaId } from '../config/pilot';

export type PriceQuote =
  | { kind: 'fixed'; amount: number }
  | { kind: 'operator' };

/**
 * Sample price lookup. Same LGA and different LGAs have set prices; if either
 * end has no set price (or the seller is not sure) an operator confirms it.
 */
export function lookupPrice(pickup: LgaId, dropoff: LgaId): PriceQuote {
  if (PRICES.operatorPricedLgas.includes(pickup) || PRICES.operatorPricedLgas.includes(dropoff)) {
    return { kind: 'operator' };
  }
  return { kind: 'fixed', amount: pickup === dropoff ? PRICES.sameLga : PRICES.differentLga };
}

export function isValidOperatorPrice(amount: number): boolean {
  return (
    Number.isInteger(amount) && amount >= PRICES.operatorMin && amount <= PRICES.operatorMax
  );
}
