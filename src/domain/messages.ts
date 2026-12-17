import { LGAS, type LgaId } from '../config/pilot';
import { itemLabel, lgaLabel, t } from '../i18n';
import { formatNaira, formatNairaPlain } from './format';
import type { RiderOfferView, SellerRequestView } from './privacy';
import { formatTime, formatWindow } from './time';
import type { AreaOnly, DeliveryRequest, MessageKind, Rider } from './types';

const place = (p: AreaOnly) => `${p.area}, ${lgaLabel(p.lga)}`;
const route = (r: Pick<DeliveryRequest, 'pickup' | 'dropoff'>) =>
  t.common.route(lgaLabel(r.pickup.lga), lgaLabel(r.dropoff.lga));

/** Text of a ready-written WhatsApp update to the seller. */
export function buildSellerMessage(kind: MessageKind, req: DeliveryRequest, rider?: Rider): string {
  const body = (() => {
    switch (kind) {
      case 'price_ready':
        return t.wa.priceReady(req.id, route(req), formatNaira(req.price ?? 0));
      case 'rider_found':
        return t.wa.riderFound(
          req.id,
          rider?.name ?? '',
          rider ? t.vehicle[rider.vehicle].toLowerCase() : '',
          req.pickupWindow ? formatWindow(req.pickupWindow) : '',
        );
      case 'picked_up':
        return t.wa.pickedUp(req.id);
      case 'delivered':
        return t.wa.delivered(req.id, formatTime(req.deliveredAt ?? req.statusAt));
      case 'no_rider':
        return t.wa.noRider(req.id);
      case 'rider_changed':
        return t.wa.riderChanged(req.id);
      case 'code_problem':
        return t.wa.codeProblem(req.id);
    }
  })();
  return `${t.wa.prefix}\n${body}`;
}

/** Message the seller can forward to their customer: status and, once known, the code. */
export function buildCustomerShare(view: SellerRequestView): string {
  return `${t.wa.prefix}\n${t.wa.customerShare(
    view.seller.businessName,
    view.id,
    t.sellerStatus[view.status],
    view.status === 'delivered' ? null : view.customerCode,
  )}`;
}

/** Plain-text SMS version of a job offer, built only from the privacy-safe offer view. */
export function buildOfferSms(offer: RiderOfferView): string {
  return t.sms.offer(
    offer.requestId,
    place(offer.pickup),
    place(offer.dropoff),
    itemLabel(offer.itemType),
    formatTime(offer.neededBy),
    formatNairaPlain(offer.fee),
    offer.payer === 'seller' ? t.sms.payerSeller : t.sms.payerCustomer,
    formatTime(offer.expiresAt),
  );
}

/** "Gwale and Nassarawa", "parts of Ungogo", "the area you chose" */
export function ruleAreaNames(lgas: LgaId[]): string {
  const names = lgas.map((id) => {
    const lga = LGAS.find((l) => l.id === id);
    if (!lga || lga.motorcycleRules === 'unknown') return t.seller.unknownArea;
    return lga.motorcycleRules === 'partial' ? t.seller.partlyIn(lgaLabel(id)) : lgaLabel(id);
  });
  const unique = [...new Set(names)];
  if (unique.length <= 1) return unique[0] ?? '';
  return t.seller.and(unique.slice(0, -1).join(', '), unique[unique.length - 1] ?? '');
}
