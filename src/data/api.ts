/**
 * The one data module. Every read and write in the app goes through here.
 * Today it is backed by localStorage with a short simulated delay; a real
 * backend can replace this file without touching the views.
 */
import {
  DEMO,
  LOST_GOODS_PAUSES_REQUESTS,
  MAX_CODE_ATTEMPTS,
  TIME_LIMITS,
  type ItemTypeId,
  type MotorcyclePolicy,
} from '../config/pilot';
import { checkCode, generateCode, isWellFormedCode, type CodeResult } from '../domain/codes';
import {
  canOfferTo,
  checkStates,
  matchRiders,
  riderAvailability,
  type CheckState,
  type MatchResult,
  type Unavailable,
} from '../domain/eligibility';
import { buildOfferSms, buildSellerMessage } from '../domain/messages';
import { isValidOperatorPrice, lookupPrice } from '../domain/price';
import {
  riderPublicProfile,
  riderViewOf,
  sellerViewOf,
  type RiderJobView,
  type RiderOfferView,
  type RiderPastView,
  type RiderPublicProfile,
  type SellerRequestView,
} from '../domain/privacy';
import { buildQueue, groupOf, isMissedPickup, isUpdateOverdue, type QueueEntry, type QueueGroup } from '../domain/queue';
import { ALL_STATUSES, InvalidTransitionError, transition } from '../domain/status';
import { MINUTE, nextSlotAfter, pickupWindowFrom } from '../domain/time';
import type {
  Actor,
  AppState,
  DeliveryRequest,
  Incident,
  IncidentType,
  MessageKind,
  NewRequestInput,
  ReassignReason,
  RecordedBy,
  Rider,
  Seller,
  Status,
} from '../domain/types';
import { validateInput, type Errors, type RequestDraft } from '../domain/validation';
import { createClock, HEARTBEAT_MS, type KV } from './clock';
import { SAMPLE_SELLER, sampleState } from './sample';

export const STORAGE_KEYS = {
  state: 'aike-prototype/state/v1',
  clock: 'aike-prototype/clock/v1',
  device: 'aike-prototype/device/v1',
} as const;

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

/** The (simulated) connection is down. Nothing was saved. */
export class NetworkError extends Error {
  constructor() {
    super('Not sent: no connection.');
    this.name = 'NetworkError';
  }
}

export type ApiErrorCode =
  | 'not_found'
  | 'invalid_transition'
  | 'paused'
  | 'invalid_input'
  | 'not_eligible'
  | 'route_check_needed'
  | 'offer_gone'
  | 'not_your_job'
  | 'invalid_price'
  | 'invalid_code'
  | 'no_slot'
  | 'not_delivered'
  | 'already_rated'
  | 'not_reviewed';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly errors?: Errors;
  constructor(code: ApiErrorCode, errors?: Errors) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.errors = errors;
  }
}

/* ------------------------------------------------------------------ */
/* View types returned to the interface                                */
/* ------------------------------------------------------------------ */

export interface RiderStatusView {
  rider: Rider;
  checks: CheckState[];
  verified: boolean;
  busyReason: Unavailable | null;
}

export interface OpsRequestView {
  request: DeliveryRequest;
  group: QueueGroup | null;
  match: MatchResult | null;
  offeredRider: Rider | null;
  assignedRider: Rider | null;
  /** SMS text for the offered rider, built from the privacy-safe offer view. */
  offerSms: string | null;
  missedPickup: boolean;
  overdue: boolean;
  incidents: Incident[];
  nextSlot: number | null;
  riderNames: Record<string, string>;
}

export interface QueueView {
  groups: { group: QueueGroup; entries: QueueEntry[] }[];
  intake: AppState['intake'];
  pausingIncident: Incident | null;
  riders: Rider[];
  openIncidents: Incident[];
}

export interface RiderJobsView {
  rider: RiderPublicProfile;
  checks: CheckState[];
  verified: boolean;
  offers: RiderOfferView[];
  active: RiderJobView[];
  past: RiderPastView[];
}

export interface DeviceData {
  seller: Seller | null;
  draft: { draft: RequestDraft; key: string } | null;
  incidentDrafts: Record<string, { type: IncidentType | ''; details: string; key: string }>;
}

/* ------------------------------------------------------------------ */
/* Storage helpers                                                     */
/* ------------------------------------------------------------------ */

export function memoryStorage(): KV {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

/** localStorage if it works, otherwise memory. Never throws. */
export function safeLocalStorage(): { kv: KV; mode: 'local' | 'memory' } {
  try {
    const ls = globalThis.localStorage;
    const probe = 'aike-prototype/probe';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { kv: ls, mode: 'local' };
  } catch {
    return { kv: memoryStorage(), mode: 'memory' };
  }
}

function isValidState(x: unknown): x is AppState {
  if (!x || typeof x !== 'object') return false;
  const s = x as AppState;
  return (
    s.version === 1 &&
    Array.isArray(s.requests) &&
    Array.isArray(s.riders) &&
    Array.isArray(s.incidents) &&
    typeof s.settings === 'object' &&
    s.settings !== null &&
    typeof s.intake === 'object' &&
    s.intake !== null &&
    Number.isFinite(s.nextRequestNumber) &&
    Number.isFinite(s.nextIncidentNumber) &&
    s.requests.every(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        ALL_STATUSES.includes(r.status) &&
        Array.isArray(r.history) &&
        Array.isArray(r.messages) &&
        Array.isArray(r.passes) &&
        Array.isArray(r.formerRiders) &&
        r.pickup &&
        r.dropoff,
    ) &&
    s.riders.every((r) => r && typeof r.id === 'string' && r.checks && typeof r.checks === 'object')
  );
}

/* ------------------------------------------------------------------ */
/* Time rules                                                          */
/* ------------------------------------------------------------------ */

/** Applies rules that depend only on time. Returns true if anything changed. */
export function applyTimeRules(state: AppState, now: number): boolean {
  let changed = false;
  for (const req of state.requests) {
    if (req.status === 'offered' && req.offer && now >= req.offer.expiresAt) {
      const riderId = req.offer.riderId;
      move(req, 'waiting', req.offer.expiresAt);
      req.passes.push({ riderId, reason: 'no_answer', at: req.offer.expiresAt });
      req.history.push({ type: 'rider_no_answer', riderId, at: req.offer.expiresAt });
      req.offer = null;
      changed = true;
    }
  }
  return changed;
}

function move(req: DeliveryRequest, to: Status, now: number) {
  req.status = transition(req.status, to);
  req.statusAt = now;
}

function addMessage(req: DeliveryRequest, kind: MessageKind, now: number, rider?: Rider) {
  req.messages.push({
    id: `${req.id}-m${req.messages.length + 1}`,
    kind,
    audience: 'seller',
    text: buildSellerMessage(kind, req, rider),
    createdAt: now,
    sentAt: null,
  });
}

/* ------------------------------------------------------------------ */
/* The API                                                             */
/* ------------------------------------------------------------------ */

export interface ApiOptions {
  /** Storage to use. Defaults to localStorage, or memory if that is blocked. */
  storage?: KV;
  storageMode?: 'local' | 'memory';
  delayMs?: number;
  realNow?: () => number;
  /** Listen for other tabs and keep the clock alive. Off in tests. */
  live?: boolean;
}

export function createApi(options: ApiOptions = {}) {
  const resolved = options.storage
    ? { kv: options.storage, mode: options.storageMode ?? ('local' as const) }
    : safeLocalStorage();
  let kv: KV = resolved.kv;
  let storageMode: 'local' | 'memory' = resolved.mode;
  const delayMs = options.delayMs ?? DEMO.apiDelayMs;
  const clock = createClock(kv, STORAGE_KEYS.clock, options.realNow);
  const listeners = new Set<() => void>();

  function notify() {
    listeners.forEach((l) => l());
  }

  function seed(): AppState {
    const s = sampleState(startOfDemo());
    save(s);
    return s;
  }

  /** The demo day's 2:00 pm, the anchor for sample data. */
  function startOfDemo(): number {
    const d = new Date(clock.now());
    d.setHours(DEMO.startHour, DEMO.startMinute, 0, 0);
    return d.getTime();
  }

  function load(): AppState {
    try {
      const raw = kv.getItem(STORAGE_KEYS.state);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidState(parsed)) return parsed;
      }
    } catch {
      // Corrupt data or blocked storage: fall through to the sample data.
    }
    return seed();
  }

  function save(state: AppState) {
    const json = JSON.stringify(state);
    try {
      kv.setItem(STORAGE_KEYS.state, json);
    } catch {
      // Storage full or blocked mid-session: keep going in memory.
      const mem = memoryStorage();
      mem.setItem(STORAGE_KEYS.state, json);
      kv = mem;
      storageMode = 'memory';
    }
  }

  const wait = () => (delayMs > 0 ? new Promise<void>((r) => setTimeout(r, delayMs)) : Promise.resolve());

  async function read<T>(fn: (state: AppState, now: number) => T): Promise<T> {
    await wait();
    const now = clock.now();
    const state = load();
    if (applyTimeRules(state, now)) {
      save(state);
      queueMicrotask(notify);
    }
    return fn(state, now);
  }

  /**
   * A write that goes "over the network": it fails with NetworkError when the
   * demo connection is dropped, and nothing is saved.
   */
  async function write<T>(fn: (state: AppState, now: number) => T, network = true): Promise<T> {
    await wait();
    const state = load();
    if (network && state.settings.offline) throw new NetworkError();
    const now = clock.now();
    applyTimeRules(state, now);
    let result: T;
    try {
      result = fn(state, now);
    } catch (e) {
      if (e instanceof InvalidTransitionError) throw new ApiError('invalid_transition');
      throw e;
    }
    save(state);
    notify();
    return result;
  }

  function find(state: AppState, id: string): DeliveryRequest {
    const req = state.requests.find((r) => r.id === id);
    if (!req) throw new ApiError('not_found');
    return req;
  }

  const riderOf = (state: AppState, id: string | null | undefined) =>
    id ? state.riders.find((r) => r.id === id) ?? null : null;

  /* ---------------- Device storage (works offline) ---------------- */

  function loadDevice(): DeviceData {
    try {
      const raw = kv.getItem(STORAGE_KEYS.device);
      const parsed = raw ? (JSON.parse(raw) as DeviceData) : null;
      if (parsed && typeof parsed === 'object') {
        return {
          seller: parsed.seller ?? null,
          draft: parsed.draft ?? null,
          incidentDrafts: parsed.incidentDrafts ?? {},
        };
      }
    } catch {
      // ignore and start empty
    }
    return { seller: null, draft: null, incidentDrafts: {} };
  }

  function saveDevice(d: DeviceData) {
    try {
      kv.setItem(STORAGE_KEYS.device, JSON.stringify(d));
    } catch {
      // Nothing more we can do; the form still holds the entries.
    }
  }

  const device = {
    async getSeller(): Promise<Seller> {
      return loadDevice().seller ?? { ...SAMPLE_SELLER };
    },
    async saveSeller(seller: Seller): Promise<void> {
      const d = loadDevice();
      saveDevice({ ...d, seller });
    },
    async getDraft(): Promise<DeviceData['draft']> {
      return loadDevice().draft;
    },
    async saveDraft(draft: RequestDraft, key: string): Promise<void> {
      const d = loadDevice();
      saveDevice({ ...d, draft: { draft, key } });
    },
    async clearDraft(): Promise<void> {
      const d = loadDevice();
      saveDevice({ ...d, draft: null });
    },
    async getIncidentDraft(requestId: string) {
      return loadDevice().incidentDrafts[requestId] ?? null;
    },
    async saveIncidentDraft(requestId: string, draft: { type: IncidentType | ''; details: string; key: string }) {
      const d = loadDevice();
      saveDevice({ ...d, incidentDrafts: { ...d.incidentDrafts, [requestId]: draft } });
    },
    async clearIncidentDraft(requestId: string) {
      const d = loadDevice();
      const { [requestId]: _removed, ...rest } = d.incidentDrafts;
      saveDevice({ ...d, incidentDrafts: rest });
    },
  };

  /* ---------------- Seller ---------------- */

  const seller = {
    getIntake: () => read((s) => ({ paused: s.intake.paused })),

    listRequests: () =>
      read((s, now) =>
        [...s.requests].sort((a, b) => b.createdAt - a.createdAt).map((r) => sellerViewOf(r, s.riders, now)),
      ),

    getRequest: (id: string) =>
      read((s, now): SellerRequestView | null => {
        const r = s.requests.find((x) => x.id === id);
        return r ? sellerViewOf(r, s.riders, now) : null;
      }),

    /** Idempotent: sending again with the same key returns the first request. */
    createRequest: (input: NewRequestInput, clientKey: string) =>
      write((s, now) => {
        const existing = s.requests.find((r) => r.clientKey === clientKey);
        if (existing) return { id: existing.id, duplicate: true };
        if (s.intake.paused) throw new ApiError('paused');
        const errors = validateInput(input, now);
        if (Object.keys(errors).length > 0) throw new ApiError('invalid_input', errors);

        const quote = lookupPrice(input.pickup.lga, input.dropoff.lga);
        const id = `AK-${s.nextRequestNumber}`;
        s.nextRequestNumber += 1;
        const req: DeliveryRequest = {
          id,
          clientKey,
          createdAt: now,
          seller: { ...input.seller },
          pickup: { ...input.pickup },
          dropoff: { ...input.dropoff },
          itemType: input.itemType as ItemTypeId,
          description: input.description,
          customerPhone: input.customerPhone,
          neededBy: input.neededBy,
          payer: input.payer,
          price: quote.kind === 'fixed' ? quote.amount : null,
          priceSource: quote.kind === 'fixed' ? 'table' : 'operator',
          status: quote.kind === 'fixed' ? 'waiting' : 'needs_price',
          statusAt: now,
          consentAt: input.consent.at ?? now,
          riderId: null,
          offer: null,
          passes: [],
          formerRiders: [],
          acceptedAt: null,
          pickupWindow: null,
          pickedUpAt: null,
          lastUpdateAt: null,
          deliveredAt: null,
          deliveredBy: null,
          customerCode: generateCode(),
          codeAttempts: 0,
          codeLocked: false,
          closedReason: null,
          rating: null,
          messages: [],
          history: [{ type: 'created', at: now }],
        };
        if (quote.kind === 'operator') req.history.push({ type: 'price_requested', at: now });
        s.requests.push(req);
        return { id, duplicate: false };
      }),

    respondToPrice: (id: string, accept: boolean) =>
      write((s, now) => {
        const req = find(s, id);
        if (accept) {
          move(req, 'waiting', now);
          req.history.push({ type: 'price_accepted', at: now });
        } else {
          move(req, 'declined', now);
          req.closedReason = 'declined_price';
          req.history.push({ type: 'price_declined', at: now });
        }
      }),

    chooseAfterNoRider: (id: string, choice: 'next_slot' | 'customer_collects') =>
      write((s, now) => {
        const req = find(s, id);
        if (choice === 'customer_collects') {
          move(req, 'customer_collects', now);
          req.closedReason = 'customer_collects';
          req.history.push({ type: 'customer_collects', at: now });
          return;
        }
        const slot = nextSlotAfter(req.neededBy, now);
        if (slot === null) throw new ApiError('no_slot');
        move(req, 'waiting', now);
        req.neededBy = slot;
        req.passes = [];
        req.history.push({ type: 'next_slot', neededBy: slot, at: now });
      }),

    rate: (id: string, value: number | 'none') =>
      write((s, now) => {
        const req = find(s, id);
        if (req.status !== 'delivered') throw new ApiError('not_delivered');
        if (req.rating) throw new ApiError('already_rated');
        if (value !== 'none' && !(Number.isInteger(value) && value >= 1 && value <= 5)) {
          throw new ApiError('invalid_input');
        }
        req.rating = { value, at: now };
        req.history.push({ type: 'rated', value, at: now });
      }),
  };

  /* ---------------- Incidents (seller or operator) ---------------- */

  /** Idempotent by clientKey, so a retried report is saved once. */
  const reportIncident = (
    requestId: string,
    report: { type: IncidentType; details: string },
    by: 'seller' | 'operator',
    clientKey: string,
  ) =>
    write((s, now) => {
      const existing = s.incidents.find((i) => i.clientKey === clientKey);
      if (existing) return { id: existing.id, duplicate: true };
      const req = find(s, requestId);
      if (!report.details.trim()) throw new ApiError('invalid_input');
      const id = `INC-${String(s.nextIncidentNumber).padStart(3, '0')}`;
      s.nextIncidentNumber += 1;
      s.incidents.push({
        id,
        requestId: req.id,
        clientKey,
        type: report.type,
        details: report.details.trim(),
        reportedAt: now,
        reportedBy: by,
        status: 'open',
        reviewedAt: null,
      });
      req.history.push({ type: 'incident', incidentId: id, at: now });
      if (report.type === 'lost' && LOST_GOODS_PAUSES_REQUESTS) {
        s.intake = { paused: true, incidentId: id, pausedAt: now };
      }
      return { id, duplicate: false };
    });

  const listIncidents = (requestId: string) =>
    read((s) => s.incidents.filter((i) => i.requestId === requestId));

  /* ---------------- Operator ---------------- */

  const ops = {
    getQueue: () =>
      read(
        (s, now): QueueView => ({
          groups: buildQueue(s, now),
          intake: s.intake,
          pausingIncident: s.incidents.find((i) => i.id === s.intake.incidentId) ?? null,
          riders: s.riders,
          openIncidents: s.incidents.filter((i) => i.status === 'open'),
        }),
      ),

    getRequest: (id: string) =>
      read((s, now): OpsRequestView | null => {
        const request = s.requests.find((r) => r.id === id);
        if (!request) return null;
        const offeredRider = request.status === 'offered' ? riderOf(s, request.offer?.riderId) : null;
        const offerView =
          offeredRider && request.offer ? riderViewOf(request, offeredRider.id, MAX_CODE_ATTEMPTS) : null;
        return {
          request,
          group: groupOf(s, request, now),
          match: request.status === 'waiting' ? matchRiders(s, request, now) : null,
          offeredRider,
          assignedRider: riderOf(s, request.riderId),
          offerSms: offerView && offerView.kind === 'offer' ? buildOfferSms(offerView) : null,
          missedPickup: isMissedPickup(request, now),
          overdue: isUpdateOverdue(request, now),
          incidents: s.incidents.filter((i) => i.requestId === id),
          nextSlot: nextSlotAfter(request.neededBy, now),
          riderNames: Object.fromEntries(s.riders.map((r) => [r.id, r.name])),
        };
      }),

    listRiders: () =>
      read((s, now): RiderStatusView[] =>
        s.riders.map((rider) => {
          const { verified, busyReason } = riderAvailability(s, rider, now);
          return { rider, checks: checkStates(rider, now), verified, busyReason };
        }),
      ),

    confirmPrice: (id: string, amount: number) =>
      write((s, now) => {
        const req = find(s, id);
        if (!isValidOperatorPrice(amount)) throw new ApiError('invalid_price');
        move(req, 'price_sent', now);
        req.price = amount;
        req.priceSource = 'operator';
        req.history.push({ type: 'price_sent', amount, at: now });
        addMessage(req, 'price_ready', now);
      }),

    offerToRider: (id: string, riderId: string, routeChecked: boolean) =>
      write((s, now) => {
        const req = find(s, id);
        if (req.status !== 'waiting') throw new ApiError('invalid_transition');
        const check = canOfferTo(s, req, riderId, routeChecked, now);
        if (!check.ok) throw new ApiError(check.reason);
        move(req, 'offered', now);
        req.offer = {
          riderId,
          offeredAt: now,
          expiresAt: now + TIME_LIMITS.offerAnswerMinutes * MINUTE,
          routeChecked,
        };
        req.history.push({ type: 'offered', riderId, at: now });
      }),

    recordPickup: (id: string) => recordPickup(id, 'operator'),
    recordRiderAnswer: (id: string, riderId: string, accepted: boolean) =>
      recordRiderAnswer(id, riderId, accepted, 'operator'),
    submitCode: (id: string, code: string) => submitCode(id, code, 'operator'),

    recordUpdate: (id: string) =>
      write((s, now) => {
        const req = find(s, id);
        if (req.status !== 'picked_up') throw new ApiError('invalid_transition');
        req.lastUpdateAt = now;
        req.history.push({ type: 'update_recorded', at: now });
      }),

    unlockCode: (id: string) =>
      write((s, now) => {
        const req = find(s, id);
        req.codeLocked = false;
        req.codeAttempts = 0;
        req.history.push({ type: 'code_unlocked', at: now });
      }),

    reassign: (id: string, reason: ReassignReason) => reassign(id, reason, 'operator'),

    markNoRider: (id: string) =>
      write((s, now) => {
        const req = find(s, id);
        move(req, 'no_rider', now);
        req.offer = null;
        req.history.push({ type: 'no_rider', at: now });
        addMessage(req, 'no_rider', now);
      }),

    retryMatching: (id: string) =>
      write((s, now) => {
        const req = find(s, id);
        move(req, 'waiting', now);
        req.passes = [];
        req.history.push({ type: 'retry_matching', at: now });
      }),

    markMessageSent: (requestId: string, messageId: string) =>
      write((s, now) => {
        const msg = find(s, requestId).messages.find((m) => m.id === messageId);
        if (!msg) throw new ApiError('not_found');
        if (msg.sentAt === null) msg.sentAt = now;
      }),

    reviewIncident: (incidentId: string) =>
      write((s, now) => {
        const inc = s.incidents.find((i) => i.id === incidentId);
        if (!inc) throw new ApiError('not_found');
        inc.status = 'reviewed';
        inc.reviewedAt = now;
      }),

    /** Resume new requests after reviewing the lost-goods report. */
    resumeIntake: (reviewed: boolean) =>
      write((s, now) => {
        if (!reviewed) throw new ApiError('not_reviewed');
        const inc = s.incidents.find((i) => i.id === s.intake.incidentId);
        if (inc && inc.status === 'open') {
          inc.status = 'reviewed';
          inc.reviewedAt = now;
        }
        s.intake = { paused: false, incidentId: null, pausedAt: null };
      }),

    reportIncident: (requestId: string, report: { type: IncidentType; details: string }, clientKey: string) =>
      reportIncident(requestId, report, 'operator', clientKey),
  };

  /* ---------------- Rider actions (rider app or operator on their behalf) ---------------- */

  function recordRiderAnswer(id: string, riderId: string, accepted: boolean, by: RecordedBy) {
    return write((s, now) => {
      const req = find(s, id);
      if (req.status !== 'offered' || req.offer?.riderId !== riderId) throw new ApiError('offer_gone');
      if (accepted) {
        move(req, 'accepted', now);
        req.riderId = riderId;
        req.acceptedAt = now;
        req.pickupWindow = pickupWindowFrom(now);
        req.offer = null;
        req.history.push({ type: 'rider_accepted', riderId, by, at: now });
        addMessage(req, 'rider_found', now, riderOf(s, riderId) ?? undefined);
      } else {
        move(req, 'waiting', now);
        req.offer = null;
        req.passes.push({ riderId, reason: 'declined', at: now });
        req.history.push({ type: 'rider_declined', riderId, by, at: now });
      }
    });
  }

  function recordPickup(id: string, by: RecordedBy, riderId?: string) {
    return write((s, now) => {
      const req = find(s, id);
      if (by === 'rider' && req.riderId !== riderId) throw new ApiError('not_your_job');
      move(req, 'picked_up', now);
      req.pickedUpAt = now;
      req.lastUpdateAt = now;
      req.history.push({ type: 'picked_up', riderId: req.riderId ?? '', by, at: now });
      addMessage(req, 'picked_up', now);
    });
  }

  function submitCode(id: string, code: string, by: RecordedBy, riderId?: string) {
    return write((s, now): CodeResult => {
      const req = find(s, id);
      if (by === 'rider' && req.riderId !== riderId) throw new ApiError('not_your_job');
      if (req.status !== 'picked_up') throw new ApiError('invalid_transition');
      if (!isWellFormedCode(code)) throw new ApiError('invalid_code');
      const wasLocked = req.codeLocked;
      const { outcome, next } = checkCode(req, code);
      req.codeAttempts = next.codeAttempts;
      req.codeLocked = next.codeLocked;
      if (outcome.result === 'correct') {
        move(req, 'delivered', now);
        req.deliveredAt = now;
        req.deliveredBy = by;
        req.history.push({ type: 'delivered', by, at: now });
        addMessage(req, 'delivered', now);
      } else if (outcome.result === 'wrong') {
        req.history.push({ type: 'code_wrong', attemptsLeft: outcome.attemptsLeft, by, at: now });
      } else if (!wasLocked) {
        req.history.push({ type: 'code_locked', at: now });
        addMessage(req, 'code_problem', now);
      }
      return outcome;
    });
  }

  function reassign(id: string, reason: ReassignReason, by: Actor, riderId?: string) {
    return write((s, now) => {
      const req = find(s, id);
      if (by === 'rider' && req.riderId !== riderId) throw new ApiError('not_your_job');
      const former = req.riderId;
      move(req, 'waiting', now);
      if (former) req.formerRiders.push({ riderId: former, reason, at: now });
      // The first rider loses the customer's details at once: they are no longer the assigned rider.
      req.riderId = null;
      req.acceptedAt = null;
      req.pickupWindow = null;
      req.history.push({ type: 'reassigned', riderId: former ?? '', reason, by, at: now });
      addMessage(req, 'rider_changed', now);
    });
  }

  const rider = {
    listRiders: ops.listRiders,

    /** Everything a rider may see. Built only from the privacy views. */
    getJobs: (riderId: string) =>
      read((s, now): RiderJobsView | null => {
        const r = riderOf(s, riderId);
        if (!r) return null;
        const views = s.requests
          .map((req) => riderViewOf(req, riderId, MAX_CODE_ATTEMPTS))
          .filter((v): v is NonNullable<typeof v> => v !== null);
        const checks = checkStates(r, now);
        return {
          rider: riderPublicProfile(r, now),
          checks,
          verified: checks.every((c) => c.state === 'valid'),
          offers: views.filter((v): v is RiderOfferView => v.kind === 'offer'),
          active: views.filter((v): v is RiderJobView => v.kind === 'assigned'),
          past: views.filter((v): v is RiderPastView => v.kind === 'past').sort((a, b) => b.at - a.at),
        };
      }),

    accept: (id: string, riderId: string) => recordRiderAnswer(id, riderId, true, 'rider'),
    decline: (id: string, riderId: string) => recordRiderAnswer(id, riderId, false, 'rider'),
    markPickedUp: (id: string, riderId: string) => recordPickup(id, 'rider', riderId),
    submitCode: (id: string, riderId: string, code: string) => submitCode(id, code, 'rider', riderId),
    cancel: (id: string, riderId: string) => reassign(id, 'rider_cancelled', 'rider', riderId),
  };

  /* ---------------- Demo tools (not "network" calls) ---------------- */

  const demo = {
    getSettings: () => read((s) => ({ ...s.settings, storageMode })),
    advance: async (minutes: number) => {
      clock.advance(minutes);
      await write(() => undefined, false);
    },
    setOffline: (offline: boolean) => write((s) => void (s.settings.offline = offline), false),
    setAllBusy: (busy: boolean) => write((s) => void (s.settings.allRidersBusy = busy), false),
    setMotorcyclePolicy: (policy: MotorcyclePolicy) =>
      write((s) => void (s.settings.motorcyclePolicy = policy), false),
    reset: async () => {
      await wait();
      const start = clock.reset();
      save(sampleState(start));
      saveDevice({ seller: null, draft: null, incidentDrafts: {} });
      notify();
    },
  };

  /* ---------------- Live updates ---------------- */

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  if (options.live && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === null || e.key === STORAGE_KEYS.clock) clock.reload();
      if (e.key === null || (Object.values(STORAGE_KEYS) as string[]).includes(e.key)) notify();
    });
    window.setInterval(() => clock.heartbeat(), HEARTBEAT_MS);
    // Apply time rules (such as unanswered offers) even when nobody is clicking.
    window.setInterval(() => {
      void read(() => undefined);
    }, 5_000);
  }

  return {
    now: () => clock.now(),
    get storageMode() {
      return storageMode;
    },
    subscribe,
    device,
    seller,
    ops,
    rider,
    demo,
    reportIncident: (requestId: string, report: { type: IncidentType; details: string }, clientKey: string) =>
      reportIncident(requestId, report, 'seller', clientKey),
    listIncidents,
  };
}

export type Api = ReturnType<typeof createApi>;

/** The app's single instance. */
export const api = createApi({ live: true });
