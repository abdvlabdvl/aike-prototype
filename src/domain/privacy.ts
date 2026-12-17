import type { CheckId, ItemTypeId } from '../config/pilot';
import { checkStates } from './eligibility';
import type {
  AreaOnly,
  DeliveryRequest,
  Payer,
  Place,
  Rider,
  Seller,
  Status,
  Vehicle,
} from './types';

/*
 * The privacy rule lives here. Each function builds a NEW object from an
 * explicit list of allowed fields, so anything not listed (customer phone,
 * exact addresses, description, seller contact, customer code) cannot leak.
 */

const areaOnly = (p: Place): AreaOnly => ({ lga: p.lga, area: p.area });

/** Before accepting: LGA and area at each end, item type, time and fee. Nothing else. */
export interface RiderOfferView {
  kind: 'offer';
  requestId: string;
  pickup: AreaOnly;
  dropoff: AreaOnly;
  itemType: ItemTypeId;
  neededBy: number;
  fee: number;
  payer: Payer;
  offeredAt: number;
  expiresAt: number;
}

/** The rider currently assigned. Still never includes the customer code. */
export interface RiderJobView {
  kind: 'assigned';
  requestId: string;
  status: 'accepted' | 'picked_up';
  pickup: Place;
  dropoff: Place;
  itemType: ItemTypeId;
  description: string;
  neededBy: number;
  fee: number;
  payer: Payer;
  customerPhone: string;
  seller: Seller;
  pickupWindow: { start: number; end: number } | null;
  codeAttemptsLeft: number;
  codeLocked: boolean;
}

export type RiderPastOutcome = 'delivered' | 'declined' | 'no_answer' | 'reassigned' | 'closed';

/** Jobs the rider no longer holds: area only, no private details. */
export interface RiderPastView {
  kind: 'past';
  requestId: string;
  pickup: AreaOnly;
  dropoff: AreaOnly;
  itemType: ItemTypeId;
  fee: number | null;
  outcome: RiderPastOutcome;
  at: number;
}

export type RiderView = RiderOfferView | RiderJobView | RiderPastView;

export function riderViewOf(
  req: DeliveryRequest,
  riderId: string,
  maxCodeAttempts: number,
): RiderView | null {
  if (req.status === 'offered' && req.offer?.riderId === riderId && req.price !== null) {
    return {
      kind: 'offer',
      requestId: req.id,
      pickup: areaOnly(req.pickup),
      dropoff: areaOnly(req.dropoff),
      itemType: req.itemType,
      neededBy: req.neededBy,
      fee: req.price,
      payer: req.payer,
      offeredAt: req.offer.offeredAt,
      expiresAt: req.offer.expiresAt,
    };
  }

  if ((req.status === 'accepted' || req.status === 'picked_up') && req.riderId === riderId && req.price !== null) {
    return {
      kind: 'assigned',
      requestId: req.id,
      status: req.status,
      pickup: { lga: req.pickup.lga, area: req.pickup.area, landmark: req.pickup.landmark },
      dropoff: { lga: req.dropoff.lga, area: req.dropoff.area, landmark: req.dropoff.landmark },
      itemType: req.itemType,
      description: req.description,
      neededBy: req.neededBy,
      fee: req.price,
      payer: req.payer,
      customerPhone: req.customerPhone,
      seller: { businessName: req.seller.businessName, whatsapp: req.seller.whatsapp },
      pickupWindow: req.pickupWindow ? { ...req.pickupWindow } : null,
      codeAttemptsLeft: Math.max(0, maxCodeAttempts - req.codeAttempts),
      codeLocked: req.codeLocked,
    };
  }

  const past = (outcome: RiderPastOutcome, at: number): RiderPastView => ({
    kind: 'past',
    requestId: req.id,
    pickup: areaOnly(req.pickup),
    dropoff: areaOnly(req.dropoff),
    itemType: req.itemType,
    fee: req.price,
    outcome,
    at,
  });

  if (req.riderId === riderId && req.status === 'delivered') {
    return past('delivered', req.deliveredAt ?? req.statusAt);
  }
  const former = [...req.formerRiders].reverse().find((f) => f.riderId === riderId);
  if (former) return past('reassigned', former.at);
  const pass = [...req.passes].reverse().find((p) => p.riderId === riderId);
  if (pass) return past(pass.reason, pass.at);
  return null;
}

/* ------------------------------------------------------------------ */
/* Rider profile shown to sellers                                      */
/* ------------------------------------------------------------------ */

export interface RiderPublicProfile {
  id: string;
  name: string;
  initials: string;
  vehicle: Vehicle;
  phone: string;
  checks: { check: CheckId; expiresAt: number }[];
}

export function riderPublicProfile(rider: Rider, now: number): RiderPublicProfile {
  return {
    id: rider.id,
    name: rider.name,
    initials: rider.initials,
    vehicle: rider.vehicle,
    phone: rider.phone,
    checks: checkStates(rider, now).flatMap((c) =>
      c.state === 'valid' ? [{ check: c.check, expiresAt: c.expiresAt }] : [],
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Seller view                                                         */
/* ------------------------------------------------------------------ */

export interface SellerRequestView {
  id: string;
  createdAt: number;
  status: Status;
  statusAt: number;
  seller: Seller;
  pickup: Place;
  dropoff: Place;
  itemType: ItemTypeId;
  description: string;
  customerPhone: string;
  neededBy: number;
  payer: Payer;
  price: number | null;
  priceSource: 'table' | 'operator';
  consentAt: number;
  /** Only once a rider has accepted. Never the rider who is merely offered. */
  rider: RiderPublicProfile | null;
  pickupWindow: { start: number; end: number } | null;
  /** Only from acceptance onwards. */
  customerCode: string | null;
  codeLocked: boolean;
  pickedUpAt: number | null;
  deliveredAt: number | null;
  closedReason: 'declined_price' | 'customer_collects' | null;
  rating: { value: number | 'none'; at: number } | null;
  reassigned: boolean;
  messages: { id: string; text: string; createdAt: number; sentAt: number | null }[];
  history: DeliveryRequest['history'];
}

export function sellerViewOf(req: DeliveryRequest, riders: Rider[], now: number): SellerRequestView {
  const hasRider = req.status === 'accepted' || req.status === 'picked_up' || req.status === 'delivered';
  const rider = hasRider ? riders.find((r) => r.id === req.riderId) : undefined;
  return {
    id: req.id,
    createdAt: req.createdAt,
    status: req.status,
    statusAt: req.statusAt,
    seller: { ...req.seller },
    pickup: { ...req.pickup },
    dropoff: { ...req.dropoff },
    itemType: req.itemType,
    description: req.description,
    customerPhone: req.customerPhone,
    neededBy: req.neededBy,
    payer: req.payer,
    price: req.price,
    priceSource: req.priceSource,
    consentAt: req.consentAt,
    rider: rider ? riderPublicProfile(rider, now) : null,
    pickupWindow: hasRider && req.pickupWindow ? { ...req.pickupWindow } : null,
    customerCode: hasRider ? req.customerCode : null,
    codeLocked: req.codeLocked,
    pickedUpAt: req.pickedUpAt,
    deliveredAt: req.deliveredAt,
    closedReason: req.closedReason,
    rating: req.rating,
    reassigned: req.formerRiders.length > 0,
    messages: req.messages.map((m) => ({ id: m.id, text: m.text, createdAt: m.createdAt, sentAt: m.sentAt })),
    history: req.history,
  };
}

/** Keys that must never appear in what a rider receives before accepting. */
export const PRIVATE_KEYS = [
  'customerPhone',
  'landmark',
  'customerCode',
  'description',
  'seller',
  'whatsapp',
] as const;

/** Walks any value and lists every object key, for tests and checks. */
export function deepKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => deepKeys(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      deepKeys(v, out);
    }
  }
  return out;
}

