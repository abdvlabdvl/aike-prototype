import type { Status } from './types';

/**
 * Every allowed status move. Anything not listed here is rejected.
 * `delivered`, `customer_collects` and `declined` are final.
 */
export const TRANSITIONS = {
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
} as const satisfies Record<Status, readonly Status[]>;

/** Statuses a request can move to from status S. */
export type NextStatus<S extends Status> = (typeof TRANSITIONS)[S][number];

export const ALL_STATUSES = Object.keys(TRANSITIONS) as Status[];

export const FINAL_STATUSES: readonly Status[] = ALL_STATUSES.filter(
  (s) => TRANSITIONS[s].length === 0,
);

export class InvalidTransitionError extends Error {
  readonly from: Status;
  readonly to: Status;
  constructor(from: Status, to: Status) {
    super(`A request cannot move from "${from}" to "${to}".`);
    this.name = 'InvalidTransitionError';
    this.from = from;
    this.to = to;
  }
}

export function canTransition(from: Status, to: Status): boolean {
  const allowed: readonly Status[] = TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

/**
 * The one transition function. Returns the new status, or throws
 * InvalidTransitionError for any move that is not in the table. The static
 * types reject illegal moves when `from` is known at compile time; the runtime
 * check covers data read from storage.
 */
export function transition<S extends Status, T extends NextStatus<S>>(from: S, to: T): T;
export function transition(from: Status, to: Status): Status;
export function transition(from: Status, to: Status): Status {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
  return to;
}

export function isFinal(status: Status): boolean {
  return FINAL_STATUSES.includes(status);
}

/** Statuses in which a rider holds the job and may see private details. */
export const ASSIGNED_STATUSES: readonly Status[] = ['accepted', 'picked_up'];
