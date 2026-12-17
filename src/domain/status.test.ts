import { describe, expect, it } from 'vitest';
import { ALL_STATUSES, InvalidTransitionError, TRANSITIONS, canTransition, transition } from './status';
import type { Status } from './types';

const TABLE: Record<Status, Status[]> = {
  needs_price: ['price_sent'],
  price_sent: ['waiting', 'declined'],
  waiting: ['offered', 'no_rider'],
  offered: ['accepted', 'waiting', 'no_rider'],
  accepted: ['picked_up', 'waiting'],
  picked_up: ['delivered'],
  delivered: [],
  no_rider: ['waiting', 'customer_collects'],
  customer_collects: [],
  declined: [],
};

describe('status transitions', () => {
  it('matches the table in the brief exactly', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual(Object.keys(TABLE).sort());
    for (const s of ALL_STATUSES) expect([...TRANSITIONS[s]].sort()).toEqual([...TABLE[s]].sort());
  });

  it('allows every move in the table', () => {
    for (const from of ALL_STATUSES) {
      for (const to of TABLE[from]) {
        expect(canTransition(from, to)).toBe(true);
        expect(transition(from, to)).toBe(to);
      }
    }
  });

  it('rejects every move that is not in the table', () => {
    let rejected = 0;
    for (const from of ALL_STATUSES) {
      for (const to of ALL_STATUSES) {
        if (TABLE[from].includes(to)) continue;
        expect(canTransition(from, to)).toBe(false);
        expect(() => transition(from, to)).toThrow(InvalidTransitionError);
        rejected += 1;
      }
    }
    expect(rejected).toBe(100 - 13); // 13 allowed moves in the table
  });

  it('treats delivered, customer_collects and declined as final', () => {
    for (const s of ['delivered', 'customer_collects', 'declined'] as const) {
      for (const to of ALL_STATUSES) expect(canTransition(s, to)).toBe(false);
    }
  });

  it('rejects unknown statuses read from storage', () => {
    expect(canTransition('bogus' as Status, 'waiting')).toBe(false);
  });
});
