import { LGAS, REQUIRED_CHECKS, type CheckId, type LgaId, type MotorcyclePolicy } from '../config/pilot';
import type { AppState, DeliveryRequest, Rider } from './types';

export type CheckState =
  | { check: CheckId; state: 'valid'; expiresAt: number }
  | { check: CheckId; state: 'expired'; expiresAt: number }
  | { check: CheckId; state: 'missing' };

export function checkStates(rider: Rider, now: number): CheckState[] {
  return REQUIRED_CHECKS.map((check): CheckState => {
    const c = rider.checks[check];
    if (!c || !c.present || c.expiresAt === null) return { check, state: 'missing' };
    if (c.expiresAt <= now) return { check, state: 'expired', expiresAt: c.expiresAt };
    return { check, state: 'valid', expiresAt: c.expiresAt };
  });
}

/** A rider is verified only if all four checks are present and in date. */
export function isVerified(rider: Rider, now: number): boolean {
  return checkStates(rider, now).every((c) => c.state === 'valid');
}

/** LGAs on this route that fall under motorcycle rules (fully, partly, or unknown). */
export function motorcycleRuleLgas(pickup: LgaId, dropoff: LgaId): LgaId[] {
  const ids = pickup === dropoff ? [pickup] : [pickup, dropoff];
  return ids.filter((id) => LGAS.find((l) => l.id === id)?.motorcycleRules !== undefined);
}

export type Unavailable =
  | { code: 'busy_demo' }
  | { code: 'on_job'; requestId: string }
  | { code: 'motorcycle_blocked'; lgas: LgaId[] }
  | { code: 'passed'; reason: 'declined' | 'no_answer' }
  | { code: 'former_rider' };

export interface MatchCandidate {
  rider: Rider;
  /** Operator must tick "I have checked this rider can work on this route" first. */
  needsRouteCheck: boolean;
  ruleLgas: LgaId[];
}

export interface MatchResult {
  eligible: MatchCandidate[];
  /** Verified riders who cannot take this job right now, with the reason. */
  unavailable: { rider: Rider; reason: Unavailable }[];
  /** Number of riders hidden from matching because a check is missing or expired. */
  hiddenCount: number;
}

/** Request a rider is currently offered or assigned, other than `exceptId`. */
export function activeJobFor(state: AppState, riderId: string, exceptId?: string): DeliveryRequest | undefined {
  return state.requests.find(
    (r) =>
      r.id !== exceptId &&
      ((r.status === 'offered' && r.offer?.riderId === riderId) ||
        ((r.status === 'accepted' || r.status === 'picked_up') && r.riderId === riderId)),
  );
}

export function riderAvailability(
  state: AppState,
  rider: Rider,
  now: number,
): { verified: boolean; busyReason: Unavailable | null } {
  const verified = isVerified(rider, now);
  if (state.settings.allRidersBusy) return { verified, busyReason: { code: 'busy_demo' } };
  const job = activeJobFor(state, rider.id);
  if (job) return { verified, busyReason: { code: 'on_job', requestId: job.id } };
  return { verified, busyReason: null };
}

/**
 * Riders who can be offered this request. Riders with a missing or expired
 * check never appear in either list.
 */
export function matchRiders(
  state: AppState,
  request: DeliveryRequest,
  now: number,
  policy: MotorcyclePolicy = state.settings.motorcyclePolicy,
): MatchResult {
  const ruleLgas = motorcycleRuleLgas(request.pickup.lga, request.dropoff.lga);
  const result: MatchResult = { eligible: [], unavailable: [], hiddenCount: 0 };

  for (const rider of state.riders) {
    if (!isVerified(rider, now)) {
      result.hiddenCount += 1;
      continue;
    }
    const pass = request.passes.find((p) => p.riderId === rider.id);
    if (pass) {
      result.unavailable.push({ rider, reason: { code: 'passed', reason: pass.reason } });
      continue;
    }
    if (request.formerRiders.some((f) => f.riderId === rider.id)) {
      result.unavailable.push({ rider, reason: { code: 'former_rider' } });
      continue;
    }
    if (state.settings.allRidersBusy) {
      result.unavailable.push({ rider, reason: { code: 'busy_demo' } });
      continue;
    }
    const job = activeJobFor(state, rider.id, request.id);
    if (job) {
      result.unavailable.push({ rider, reason: { code: 'on_job', requestId: job.id } });
      continue;
    }
    if (rider.vehicle === 'motorcycle' && ruleLgas.length > 0) {
      if (policy === 'block') {
        result.unavailable.push({ rider, reason: { code: 'motorcycle_blocked', lgas: ruleLgas } });
        continue;
      }
      result.eligible.push({ rider, needsRouteCheck: true, ruleLgas });
      continue;
    }
    result.eligible.push({ rider, needsRouteCheck: false, ruleLgas });
  }

  // Riders based at the pickup LGA first, then by name.
  result.eligible.sort((a, b) => {
    const aHome = a.rider.baseLga === request.pickup.lga ? 0 : 1;
    const bHome = b.rider.baseLga === request.pickup.lga ? 0 : 1;
    return aHome - bHome || a.rider.name.localeCompare(b.rider.name);
  });
  return result;
}

export function canOfferTo(
  state: AppState,
  request: DeliveryRequest,
  riderId: string,
  routeChecked: boolean,
  now: number,
): { ok: true } | { ok: false; reason: 'not_eligible' | 'route_check_needed' } {
  const candidate = matchRiders(state, request, now).eligible.find((c) => c.rider.id === riderId);
  if (!candidate) return { ok: false, reason: 'not_eligible' };
  if (candidate.needsRouteCheck && !routeChecked) return { ok: false, reason: 'route_check_needed' };
  return { ok: true };
}
