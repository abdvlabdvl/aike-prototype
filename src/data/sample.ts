/**
 * Sample data. Every person, number and delivery here is made up.
 * Phone numbers follow the 0800 000 00xx pattern and are never linked.
 * No reviews, ratings or statistics are invented.
 */
import { DEMO, MOTORCYCLE_POLICY, type CheckId } from '../config/pilot';
import { buildSellerMessage } from '../domain/messages';
import { DAY, MINUTE } from '../domain/time';
import type { AppState, DeliveryRequest, Rider, RiderCheck } from '../domain/types';

export const SAMPLE_SELLER = {
  businessName: "Zainab's Corner",
  whatsapp: '08000000001',
} as const;

function checks(start: number, days: Partial<Record<CheckId, number>>): Record<CheckId, RiderCheck> {
  const c = (d: number | undefined): RiderCheck =>
    d === undefined ? { present: false, expiresAt: null } : { present: true, expiresAt: start + d * DAY };
  return { id: c(days.id), ward_head: c(days.ward_head), lg_works: c(days.lg_works), dpo: c(days.dpo) };
}

export function sampleRiders(start: number): Rider[] {
  return [
    {
      id: 'r-musa',
      name: 'Musa Abdullahi',
      initials: 'MA',
      vehicle: 'motorcycle',
      phone: '08000000011',
      baseLga: 'gwale',
      hasSmartphone: true,
      checks: checks(start, { id: 900, ward_head: 160, lg_works: 210, dpo: 120 }),
    },
    {
      id: 'r-sani',
      name: 'Sani Garba',
      initials: 'SG',
      vehicle: 'motorcycle',
      phone: '08000000012',
      baseLga: 'tarauni',
      hasSmartphone: false,
      checks: checks(start, { id: 700, ward_head: 95, lg_works: 140, dpo: 60 }),
    },
    {
      id: 'r-ibrahim',
      name: 'Ibrahim Yusuf',
      initials: 'IY',
      vehicle: 'motorcycle',
      phone: '08000000013',
      baseLga: 'fagge',
      hasSmartphone: true,
      checks: checks(start, { id: 1200, ward_head: 200, lg_works: 9, dpo: 180 }),
    },
    {
      id: 'r-aminu',
      name: 'Aminu Bello',
      initials: 'AB',
      vehicle: 'tricycle',
      phone: '08000000014',
      baseLga: 'nassarawa',
      hasSmartphone: false,
      checks: checks(start, { id: 800, ward_head: 130, lg_works: 250, dpo: 75 }),
    },
    {
      id: 'r-kabiru',
      name: 'Kabiru Lawal',
      initials: 'KL',
      vehicle: 'motorcycle',
      phone: '08000000015',
      baseLga: 'dala',
      hasSmartphone: true,
      // Police (DPO) registration expired 12 days before the demo starts.
      checks: checks(start, { id: 600, ward_head: 110, lg_works: 90, dpo: -12 }),
    },
  ];
}

function base(
  partial: Pick<DeliveryRequest, 'id' | 'createdAt' | 'pickup' | 'dropoff' | 'itemType' | 'description' | 'customerPhone' | 'neededBy' | 'payer' | 'customerCode'>,
): DeliveryRequest {
  return {
    clientKey: `sample-${partial.id}`,
    seller: { ...SAMPLE_SELLER },
    price: null,
    priceSource: 'table',
    status: 'waiting',
    statusAt: partial.createdAt,
    consentAt: partial.createdAt,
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
    codeAttempts: 0,
    codeLocked: false,
    closedReason: null,
    rating: null,
    messages: [],
    history: [{ type: 'created', at: partial.createdAt }],
    ...partial,
  };
}

export function sampleState(start: number): AppState {
  const m = (mins: number) => start + mins * MINUTE;
  const riders = sampleRiders(start);
  const rider = (id: string) => riders.find((r) => r.id === id);

  // 1. Delivered earlier today.
  const delivered = base({
    id: 'AK-1038',
    createdAt: m(-150),
    pickup: { lga: 'fagge', area: 'Sabon Gari', landmark: 'House 14, blue gate behind the market' },
    dropoff: { lga: 'kano_municipal', area: 'Sharada', landmark: 'Yellow house opposite the primary school' },
    itemType: 'beauty',
    description: '3 jars of shea butter',
    customerPhone: '08000000101',
    neededBy: m(-60),
    payer: 'customer',
    customerCode: '5193',
  });
  Object.assign(delivered, {
    price: 1500,
    status: 'delivered',
    statusAt: m(-80),
    riderId: 'r-ibrahim',
    acceptedAt: m(-140),
    pickupWindow: { start: m(-140), end: m(-110) },
    pickedUpAt: m(-120),
    lastUpdateAt: m(-95),
    deliveredAt: m(-80),
    deliveredBy: 'rider',
  } satisfies Partial<DeliveryRequest>);
  delivered.history.push(
    { type: 'offered', riderId: 'r-ibrahim', at: m(-145) },
    { type: 'rider_accepted', riderId: 'r-ibrahim', by: 'rider', at: m(-140) },
    { type: 'picked_up', riderId: 'r-ibrahim', by: 'rider', at: m(-120) },
    { type: 'delivered', by: 'rider', at: m(-80) },
  );
  delivered.messages.push(
    { id: 'AK-1038-m1', kind: 'rider_found', audience: 'seller', text: buildSellerMessage('rider_found', delivered, rider('r-ibrahim')), createdAt: m(-140), sentAt: m(-139) },
    { id: 'AK-1038-m2', kind: 'picked_up', audience: 'seller', text: buildSellerMessage('picked_up', delivered), createdAt: m(-120), sentAt: m(-118) },
    { id: 'AK-1038-m3', kind: 'delivered', audience: 'seller', text: buildSellerMessage('delivered', delivered), createdAt: m(-80), sentAt: m(-78) },
  );

  // 2. Needs a price (Dawakin Kudu has no set price).
  const needsPrice = base({
    id: 'AK-1039',
    createdAt: m(-10),
    pickup: { lga: 'dala', area: 'Kofar Ruwa', landmark: 'Green gate next to the tailor' },
    dropoff: { lga: 'dawakin_kudu', area: 'Dawakin Kudu town', landmark: 'White house behind the clinic' },
    itemType: 'clothing',
    description: '2 kaftans, folded',
    customerPhone: '08000000102',
    neededBy: m(180),
    payer: 'seller',
    customerCode: '2740',
  });
  Object.assign(needsPrice, { status: 'needs_price', priceSource: 'operator' } satisfies Partial<DeliveryRequest>);
  needsPrice.history.push({ type: 'price_requested', at: m(-10) });

  // 3. Picked up, no update for 70 minutes (overdue).
  const overdue = base({
    id: 'AK-1040',
    createdAt: m(-120),
    pickup: { lga: 'tarauni', area: 'Unguwa Uku', landmark: 'Shop 3, row of blue shops' },
    dropoff: { lga: 'ungogo', area: 'Rijiyar Zaki', landmark: 'Brown gate near the water tank' },
    itemType: 'home',
    description: 'Set of 6 glass cups',
    customerPhone: '08000000103',
    neededBy: m(60),
    payer: 'seller',
    customerCode: '8061',
  });
  Object.assign(overdue, {
    price: 1500,
    status: 'picked_up',
    statusAt: m(-85),
    riderId: 'r-sani',
    acceptedAt: m(-110),
    pickupWindow: { start: m(-110), end: m(-80) },
    pickedUpAt: m(-85),
    lastUpdateAt: m(-70),
  } satisfies Partial<DeliveryRequest>);
  overdue.history.push(
    { type: 'offered', riderId: 'r-sani', at: m(-115) },
    { type: 'rider_accepted', riderId: 'r-sani', by: 'operator', at: m(-110) },
    { type: 'picked_up', riderId: 'r-sani', by: 'operator', at: m(-85) },
    { type: 'update_recorded', at: m(-70) },
  );
  overdue.messages.push(
    { id: 'AK-1040-m1', kind: 'rider_found', audience: 'seller', text: buildSellerMessage('rider_found', overdue, rider('r-sani')), createdAt: m(-110), sentAt: m(-108) },
    { id: 'AK-1040-m2', kind: 'picked_up', audience: 'seller', text: buildSellerMessage('picked_up', overdue), createdAt: m(-85), sentAt: null },
  );

  // 4. Waiting for a rider.
  const waiting = base({
    id: 'AK-1041',
    createdAt: m(-5),
    pickup: { lga: 'kano_municipal', area: 'Kofar Mata', landmark: 'House 7, red door by the mosque' },
    dropoff: { lga: 'kano_municipal', area: 'Gidan Makama', landmark: 'Cream house with a black gate' },
    itemType: 'accessories',
    description: '1 handbag, wrapped',
    customerPhone: '08000000104',
    neededBy: m(120),
    payer: 'customer',
    customerCode: '3958',
  });
  Object.assign(waiting, { price: 1000, status: 'waiting' } satisfies Partial<DeliveryRequest>);

  return {
    version: 1,
    requests: [delivered, needsPrice, overdue, waiting],
    riders,
    incidents: [],
    settings: { motorcyclePolicy: MOTORCYCLE_POLICY, allRidersBusy: false, offline: false },
    intake: { paused: false, incidentId: null, pausedAt: null },
    nextRequestNumber: DEMO.firstRequestNumber,
    nextIncidentNumber: 1,
  };
}
