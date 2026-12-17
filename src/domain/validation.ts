import { DESCRIPTION_MAX } from '../config/pilot';
import { isProhibited } from '../i18n';
import { normalizePhone } from './phone';
import { slotsFor } from './time';
import type { NewRequestInput, Place } from './types';

/** Field keys in the order they appear on screen (used to focus the first error). */
export const FIELD_ORDER = [
  'pickup.lga',
  'pickup.area',
  'pickup.landmark',
  'dropoff.lga',
  'dropoff.area',
  'dropoff.landmark',
  'itemType',
  'description',
  'customerPhone',
  'neededBy',
  'payer',
  'seller.businessName',
  'seller.whatsapp',
  'consent.itemRules',
  'consent.shareDetails',
] as const;

export type FieldKey = (typeof FIELD_ORDER)[number];

export type FieldError =
  | 'lgaRequired'
  | 'areaRequired'
  | 'landmarkRequired'
  | 'itemRequired'
  | 'itemNotAccepted'
  | 'descriptionRequired'
  | 'descriptionTooLong'
  | 'phoneRequired'
  | 'phoneInvalid'
  | 'whatsappRequired'
  | 'whatsappInvalid'
  | 'neededByRequired'
  | 'neededByPassed'
  | 'payerRequired'
  | 'businessRequired'
  | 'consentItems'
  | 'consentShare';

export type Errors = Partial<Record<FieldKey, FieldError>>;

/** A draft as typed on screen: selects may still be empty. */
export interface RequestDraft {
  pickup: { lga: string; area: string; landmark: string };
  dropoff: { lga: string; area: string; landmark: string };
  itemType: string;
  description: string;
  customerPhone: string;
  neededBy: number | null;
  payer: string;
  seller: { businessName: string; whatsapp: string };
  consent: { itemRules: boolean; shareDetails: boolean; at: number | null };
}

export const STEP_FIELDS: Record<'route' | 'item' | 'review', readonly FieldKey[]> = {
  route: ['pickup.lga', 'pickup.area', 'pickup.landmark', 'dropoff.lga', 'dropoff.area', 'dropoff.landmark'],
  item: ['itemType', 'description', 'customerPhone', 'neededBy', 'payer'],
  review: ['seller.businessName', 'seller.whatsapp', 'consent.itemRules', 'consent.shareDetails'],
};

function placeErrors(prefix: 'pickup' | 'dropoff', p: RequestDraft['pickup'], errors: Errors) {
  if (!p.lga) errors[`${prefix}.lga`] = 'lgaRequired';
  if (!p.area.trim()) errors[`${prefix}.area`] = 'areaRequired';
  if (!p.landmark.trim()) errors[`${prefix}.landmark`] = 'landmarkRequired';
}

export function validateDraft(d: RequestDraft, now: number): Errors {
  const errors: Errors = {};
  placeErrors('pickup', d.pickup, errors);
  placeErrors('dropoff', d.dropoff, errors);

  if (!d.itemType) errors.itemType = 'itemRequired';
  else if (isProhibited(d.itemType)) errors.itemType = 'itemNotAccepted';

  const desc = d.description.trim();
  if (d.itemType === 'other' && !desc) errors.description = 'descriptionRequired';
  else if (desc.length > DESCRIPTION_MAX) errors.description = 'descriptionTooLong';

  if (!d.customerPhone.trim()) errors.customerPhone = 'phoneRequired';
  else if (!normalizePhone(d.customerPhone)) errors.customerPhone = 'phoneInvalid';

  if (d.neededBy === null) errors.neededBy = 'neededByRequired';
  else if (!slotsFor(now).includes(d.neededBy)) errors.neededBy = 'neededByPassed';

  if (d.payer !== 'seller' && d.payer !== 'customer') errors.payer = 'payerRequired';

  if (!d.seller.businessName.trim()) errors['seller.businessName'] = 'businessRequired';
  if (!d.seller.whatsapp.trim()) errors['seller.whatsapp'] = 'whatsappRequired';
  else if (!normalizePhone(d.seller.whatsapp)) errors['seller.whatsapp'] = 'whatsappInvalid';

  if (!d.consent.itemRules) errors['consent.itemRules'] = 'consentItems';
  if (!d.consent.shareDetails) errors['consent.shareDetails'] = 'consentShare';
  return errors;
}

export function errorsFor(errors: Errors, fields: readonly FieldKey[]): Errors {
  const out: Errors = {};
  for (const f of fields) if (errors[f]) out[f] = errors[f];
  return out;
}

export function firstErrorField(errors: Errors): FieldKey | null {
  return FIELD_ORDER.find((f) => errors[f]) ?? null;
}

const cleanPlace = (p: RequestDraft['pickup']): Place => ({
  lga: p.lga as Place['lga'],
  area: p.area.trim(),
  landmark: p.landmark.trim(),
});

/** Turns a valid draft into the input the data module accepts. */
export function draftToInput(d: RequestDraft): NewRequestInput {
  return {
    pickup: cleanPlace(d.pickup),
    dropoff: cleanPlace(d.dropoff),
    itemType: d.itemType as NewRequestInput['itemType'],
    description: d.description.trim(),
    customerPhone: normalizePhone(d.customerPhone) ?? d.customerPhone,
    neededBy: d.neededBy ?? 0,
    payer: d.payer as NewRequestInput['payer'],
    seller: {
      businessName: d.seller.businessName.trim(),
      whatsapp: normalizePhone(d.seller.whatsapp) ?? d.seller.whatsapp,
    },
    consent: { ...d.consent },
  };
}

/** The data module re-checks every request, so a bad view cannot save bad data. */
export function validateInput(input: NewRequestInput, now: number): Errors {
  return validateDraft(
    {
      pickup: input.pickup,
      dropoff: input.dropoff,
      itemType: input.itemType,
      description: input.description,
      customerPhone: input.customerPhone,
      neededBy: input.neededBy,
      payer: input.payer,
      seller: input.seller,
      consent: input.consent,
    },
    now,
  );
}

export function emptyDraft(): RequestDraft {
  return {
    pickup: { lga: '', area: '', landmark: '' },
    dropoff: { lga: '', area: '', landmark: '' },
    itemType: '',
    description: '',
    customerPhone: '',
    neededBy: null,
    payer: '',
    seller: { businessName: '', whatsapp: '' },
    consent: { itemRules: false, shareDetails: false, at: null },
  };
}
