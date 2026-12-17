import type {
  CheckId,
  ItemTypeId,
  LgaId,
  MotorcyclePolicy,
  ProhibitedItemId,
} from '../config/pilot';

export type Status =
  | 'needs_price'
  | 'price_sent'
  | 'waiting'
  | 'offered'
  | 'accepted'
  | 'picked_up'
  | 'delivered'
  | 'no_rider'
  | 'customer_collects'
  | 'declined';

export interface Place {
  lga: LgaId;
  area: string;
  landmark: string;
}

/** What a rider may see of a place before accepting. */
export interface AreaOnly {
  lga: LgaId;
  area: string;
}

export type Payer = 'seller' | 'customer';

export interface Seller {
  businessName: string;
  whatsapp: string;
}

export type Actor = 'seller' | 'operator' | 'rider' | 'system';

/** Who recorded a rider action: the rider in the app, or the operator on their behalf. */
export type RecordedBy = 'rider' | 'operator';

export interface Offer {
  riderId: string;
  offeredAt: number;
  expiresAt: number;
  /** Operator ticked "I have checked this rider can work on this route". */
  routeChecked: boolean;
}

export type PassReason = 'declined' | 'no_answer';
export type ReassignReason = 'rider_cancelled' | 'missed_pickup';

export type MessageKind =
  | 'price_ready'
  | 'rider_found'
  | 'picked_up'
  | 'delivered'
  | 'no_rider'
  | 'rider_changed'
  | 'code_problem';

/** A ready-written WhatsApp update that the operator sends by hand. */
export interface OutgoingMessage {
  id: string;
  kind: MessageKind;
  audience: 'seller';
  text: string;
  createdAt: number;
  sentAt: number | null;
}

export type HistoryEvent =
  | { type: 'created' }
  | { type: 'price_requested' }
  | { type: 'price_sent'; amount: number }
  | { type: 'price_accepted' }
  | { type: 'price_declined' }
  | { type: 'offered'; riderId: string }
  | { type: 'rider_accepted'; riderId: string; by: RecordedBy }
  | { type: 'rider_declined'; riderId: string; by: RecordedBy }
  | { type: 'rider_no_answer'; riderId: string }
  | { type: 'reassigned'; riderId: string; reason: ReassignReason; by: Actor }
  | { type: 'picked_up'; riderId: string; by: RecordedBy }
  | { type: 'update_recorded' }
  | { type: 'code_wrong'; attemptsLeft: number; by: RecordedBy }
  | { type: 'code_locked' }
  | { type: 'code_unlocked' }
  | { type: 'delivered'; by: RecordedBy }
  | { type: 'no_rider' }
  | { type: 'next_slot'; neededBy: number }
  | { type: 'retry_matching' }
  | { type: 'customer_collects' }
  | { type: 'incident'; incidentId: string }
  | { type: 'rated'; value: number | 'none' };

export type HistoryEntry = HistoryEvent & { at: number };

export interface DeliveryRequest {
  id: string;
  /** Idempotency key from the device that sent the request (stops duplicates on retry). */
  clientKey: string;
  createdAt: number;
  seller: Seller;
  pickup: Place;
  dropoff: Place;
  itemType: ItemTypeId;
  description: string;
  customerPhone: string;
  /** Demo-clock time of the chosen "needed by" slot. */
  neededBy: number;
  payer: Payer;
  /** Rider fee in naira; null until an operator confirms it. */
  price: number | null;
  priceSource: 'table' | 'operator';
  status: Status;
  statusAt: number;
  /** When the seller ticked both consent boxes (demo clock). */
  consentAt: number;
  /** Rider who accepted and still holds the job (accepted or picked_up). */
  riderId: string | null;
  offer: Offer | null;
  passes: { riderId: string; reason: PassReason; at: number }[];
  formerRiders: { riderId: string; reason: ReassignReason; at: number }[];
  acceptedAt: number | null;
  pickupWindow: { start: number; end: number } | null;
  pickedUpAt: number | null;
  /** Last time anyone heard from the rider while the goods were on the way. */
  lastUpdateAt: number | null;
  deliveredAt: number | null;
  deliveredBy: RecordedBy | null;
  customerCode: string;
  codeAttempts: number;
  codeLocked: boolean;
  closedReason: 'declined_price' | 'customer_collects' | null;
  rating: { value: number | 'none'; at: number } | null;
  messages: OutgoingMessage[];
  history: HistoryEntry[];
}

export type IncidentType = 'lost' | 'damaged' | 'no_show' | 'other';

export interface Incident {
  id: string;
  requestId: string;
  /** Idempotency key so a retried report is saved only once. */
  clientKey: string;
  type: IncidentType;
  details: string;
  reportedAt: number;
  reportedBy: 'seller' | 'operator';
  status: 'open' | 'reviewed';
  reviewedAt: number | null;
}

export type Vehicle = 'motorcycle' | 'tricycle';

export interface RiderCheck {
  present: boolean;
  /** Demo-clock time at which the check stops being valid. */
  expiresAt: number | null;
}

export interface Rider {
  id: string;
  name: string;
  initials: string;
  vehicle: Vehicle;
  phone: string;
  baseLga: LgaId;
  hasSmartphone: boolean;
  checks: Record<CheckId, RiderCheck>;
}

export interface AppSettings {
  motorcyclePolicy: MotorcyclePolicy;
  allRidersBusy: boolean;
  offline: boolean;
}

export interface IntakeState {
  paused: boolean;
  incidentId: string | null;
  pausedAt: number | null;
}

export interface AppState {
  version: 1;
  requests: DeliveryRequest[];
  riders: Rider[];
  incidents: Incident[];
  settings: AppSettings;
  intake: IntakeState;
  nextRequestNumber: number;
  nextIncidentNumber: number;
}

/** What the seller picks in the item list: an accepted type or a prohibited one. */
export type ItemChoice = ItemTypeId | ProhibitedItemId;

export interface NewRequestInput {
  pickup: Place;
  dropoff: Place;
  itemType: ItemChoice;
  description: string;
  customerPhone: string;
  neededBy: number;
  payer: Payer;
  seller: Seller;
  consent: { itemRules: boolean; shareDetails: boolean; at: number | null };
}
