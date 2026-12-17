/**
 * Pilot settings for the Aike prototype.
 *
 * Every LGA, price, time limit, item list and policy switch lives in this one
 * file. Values marked PLACEHOLDER are not research: replace them before any
 * real pilot. Interface wording lives in src/i18n/en.ts, not here.
 */

/* ------------------------------------------------------------------ */
/* Areas                                                               */
/* ------------------------------------------------------------------ */

/**
 * Motorcycle rule coverage, as far as we know:
 * - "full": police enforce the commercial motorcycle ban across the LGA
 * - "partial": the ban covers only parts of the LGA
 * - "unknown": the seller does not know the LGA, so we assume rules may apply
 *
 * PLACEHOLDER: coverage is taken from public reporting and is not officially
 * confirmed. Whether delivery bikes are covered is also NOT confirmed.
 */
export type MotorcycleCoverage = 'full' | 'partial' | 'unknown';

export const LGAS = [
  { id: 'kano_municipal', name: 'Kano Municipal', motorcycleRules: 'full' },
  { id: 'gwale', name: 'Gwale', motorcycleRules: 'full' },
  { id: 'dala', name: 'Dala', motorcycleRules: 'full' },
  { id: 'fagge', name: 'Fagge', motorcycleRules: 'full' },
  { id: 'nassarawa', name: 'Nassarawa', motorcycleRules: 'full' },
  { id: 'tarauni', name: 'Tarauni', motorcycleRules: 'full' },
  { id: 'kumbotso', name: 'Kumbotso', motorcycleRules: 'full' },
  { id: 'ungogo', name: 'Ungogo', motorcycleRules: 'partial' },
  { id: 'dawakin_kudu', name: 'Dawakin Kudu', motorcycleRules: 'partial' },
  // The label "Not sure" is interface text, so it lives in src/i18n/en.ts.
  { id: 'not_sure', name: null, motorcycleRules: 'unknown' },
] as const satisfies ReadonlyArray<{
  id: string;
  name: string | null;
  motorcycleRules: MotorcycleCoverage;
}>;

export type LgaId = (typeof LGAS)[number]['id'];

export const LGA_IDS: readonly LgaId[] = LGAS.map((l) => l.id);

/* ------------------------------------------------------------------ */
/* Prices                                                              */
/* ------------------------------------------------------------------ */

export const PRICES = {
  /** PLACEHOLDER: sample fee in naira when pickup and drop-off are in the same LGA. */
  sameLga: 1000,
  /** PLACEHOLDER: sample fee in naira when pickup and drop-off are in different LGAs. */
  differentLga: 1500,
  /**
   * PLACEHOLDER: LGAs with no set price. If either end is one of these, an
   * operator confirms the price by hand.
   */
  operatorPricedLgas: ['dawakin_kudu', 'not_sure'] as readonly LgaId[],
  /** PLACEHOLDER: lowest and highest price an operator can send (naira). */
  operatorMin: 500,
  operatorMax: 10000,
} as const;

/* ------------------------------------------------------------------ */
/* Time limits (minutes)                                               */
/* ------------------------------------------------------------------ */

export const TIME_LIMITS = {
  /** PLACEHOLDER: how long a rider has to answer an offer. */
  offerAnswerMinutes: 10,
  /** PLACEHOLDER: length of the pickup window once a rider accepts. */
  pickupWindowMinutes: 30,
  /** PLACEHOLDER: a delivery update is overdue after this long with no news. */
  updateOverdueMinutes: 60,
  /** PLACEHOLDER: how soon we expect to find a rider, used for the "not confirmed yet" pickup estimate. */
  expectedMatchMinutes: 15,
} as const;

/** "Needed by" time slots, offered for the rest of today only. */
export const SLOTS = {
  /** PLACEHOLDER: first slot of the day (24-hour clock). */
  firstHour: 10,
  /** PLACEHOLDER: last slot of the day (24-hour clock), i.e. 7:00 pm. */
  lastHour: 19,
  /** PLACEHOLDER: one slot every hour. */
  stepMinutes: 60,
  /** PLACEHOLDER: a slot must be at least this far away to be offered. */
  minLeadMinutes: 90,
} as const;

/* ------------------------------------------------------------------ */
/* Items                                                               */
/* ------------------------------------------------------------------ */

/** Item types a seller can send. "other" needs a short description. */
export const ITEM_TYPES = ['clothing', 'beauty', 'accessories', 'home', 'other'] as const;
export type ItemTypeId = (typeof ITEM_TYPES)[number];

/**
 * PLACEHOLDER: items Aike does not carry. Sample list only; it still needs
 * legal review.
 */
export const PROHIBITED_ITEMS = [
  'food_drinks',
  'medicines',
  'cash',
  'fuel_gas',
  'weapons',
  'illegal',
] as const;
export type ProhibitedItemId = (typeof PROHIBITED_ITEMS)[number];

/**
 * PLACEHOLDER: prohibited items that also appear in the item type list, so a
 * seller who picks one is stopped at that step with the reason.
 */
export const PROHIBITED_IN_ITEM_LIST = [
  'food_drinks',
  'medicines',
  'cash',
  'fuel_gas',
] as const satisfies readonly ProhibitedItemId[];

/** Description length limits. PLACEHOLDER. */
export const DESCRIPTION_MAX = 120;

/* ------------------------------------------------------------------ */
/* Riders                                                              */
/* ------------------------------------------------------------------ */

/** All four checks must be present and in date before a rider can be matched. */
export const REQUIRED_CHECKS = ['id', 'ward_head', 'lg_works', 'dpo'] as const;
export type CheckId = (typeof REQUIRED_CHECKS)[number];

/** PLACEHOLDER: warn the operator this many days before a check expires. */
export const CHECK_EXPIRY_WARNING_DAYS = 14;

/* ------------------------------------------------------------------ */
/* Policy switches                                                     */
/* ------------------------------------------------------------------ */

export type MotorcyclePolicy = 'notice' | 'block';

/**
 * PLACEHOLDER policy until the motorcycle rules are officially confirmed.
 * - "notice": tell the seller rules apply; operator must tick a route check
 *   before offering a job to a motorcycle rider.
 * - "block": remove motorcycle riders from matching in LGAs under the rules.
 * Demo tools can switch this at runtime; a reset returns to this default.
 */
export const MOTORCYCLE_POLICY: MotorcyclePolicy = 'notice';

/** A report of lost goods pauses new requests until an operator resumes them. */
export const LOST_GOODS_PAUSES_REQUESTS = true;

/** PLACEHOLDER: wrong customer codes allowed before code entry locks. */
export const MAX_CODE_ATTEMPTS = 3;

/** Number of digits in the customer code. */
export const CODE_LENGTH = 4;

/* ------------------------------------------------------------------ */
/* Prototype behaviour                                                 */
/* ------------------------------------------------------------------ */

export const DEMO = {
  /** The demo clock starts at 2:00 pm on first load and after each reset. */
  startHour: 14,
  startMinute: 0,
  /** Simulated network delay for every read and write, in milliseconds. */
  apiDelayMs: 250,
  /** First request number for new requests (sample data uses lower numbers). */
  firstRequestNumber: 1042,
} as const;
