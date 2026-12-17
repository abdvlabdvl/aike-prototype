import { describe, expect, it } from 'vitest';
import { sampleState } from '../data/sample';
import { DAY } from './time';
import { canOfferTo, isVerified, matchRiders } from './eligibility';
import type { AppState, DeliveryRequest } from './types';

const START = new Date(2026, 11, 17, 14, 0).getTime();

function setup(): { state: AppState; req: DeliveryRequest } {
  const state = sampleState(START);
  const req = state.requests.find((r) => r.id === 'AK-1041');
  if (!req) throw new Error('sample missing');
  return { state, req };
}

const ids = (xs: { rider: { id: string } }[]) => xs.map((x) => x.rider.id).sort();

describe('rider eligibility', () => {
  it('needs all four checks present and in date', () => {
    const { state } = setup();
    const musa = state.riders.find((r) => r.id === 'r-musa')!;
    expect(isVerified(musa, START)).toBe(true);
    for (const check of ['id', 'ward_head', 'lg_works', 'dpo'] as const) {
      const missing = { ...musa, checks: { ...musa.checks, [check]: { present: false, expiresAt: null } } };
      expect(isVerified(missing, START)).toBe(false);
      const expired = { ...musa, checks: { ...musa.checks, [check]: { present: true, expiresAt: START - 1 } } };
      expect(isVerified(expired, START)).toBe(false);
    }
  });

  it('never matches a rider with an expired check (S8)', () => {
    const { state, req } = setup();
    const result = matchRiders(state, req, START, 'notice');
    const all = [...ids(result.eligible), ...ids(result.unavailable)];
    expect(all).not.toContain('r-kabiru');
    expect(result.hiddenCount).toBe(1);
    expect(canOfferTo(state, req, 'r-kabiru', true, START)).toEqual({ ok: false, reason: 'not_eligible' });
  });

  it('hides a rider once a check expires as time passes', () => {
    const { state, req } = setup();
    // Ibrahim's Works Department registration expires 9 days after the demo starts.
    expect(ids(matchRiders(state, req, START, 'notice').eligible)).toContain('r-ibrahim');
    expect(ids(matchRiders(state, req, START + 10 * DAY, 'notice').eligible)).not.toContain('r-ibrahim');
  });

  it('leaves out riders already on a job', () => {
    const { state, req } = setup();
    const result = matchRiders(state, req, START, 'notice');
    expect(ids(result.eligible)).toEqual(['r-aminu', 'r-ibrahim', 'r-musa']);
    expect(result.unavailable).toEqual([expect.objectContaining({ reason: { code: 'on_job', requestId: 'AK-1040' } })]);
  });

  it('notice mode: motorcycle riders stay but need the route check', () => {
    const { state, req } = setup();
    const result = matchRiders(state, req, START, 'notice');
    const musa = result.eligible.find((c) => c.rider.id === 'r-musa')!;
    const aminu = result.eligible.find((c) => c.rider.id === 'r-aminu')!;
    expect(musa.needsRouteCheck).toBe(true);
    expect(aminu.needsRouteCheck).toBe(false);
    expect(canOfferTo(state, req, 'r-musa', false, START)).toEqual({ ok: false, reason: 'route_check_needed' });
    expect(canOfferTo(state, req, 'r-musa', true, START)).toEqual({ ok: true });
    expect(canOfferTo(state, req, 'r-aminu', false, START)).toEqual({ ok: true });
  });

  it('block mode: motorcycle riders are removed from matching', () => {
    const { state, req } = setup();
    state.settings.motorcyclePolicy = 'block';
    const result = matchRiders(state, req, START);
    expect(ids(result.eligible)).toEqual(['r-aminu']);
    expect(canOfferTo(state, req, 'r-musa', true, START)).toEqual({ ok: false, reason: 'not_eligible' });
  });

  it('nobody is eligible when all riders are busy (S7)', () => {
    const { state, req } = setup();
    state.settings.allRidersBusy = true;
    expect(matchRiders(state, req, START).eligible).toEqual([]);
  });

  it('a rider who declined is not offered the same job again', () => {
    const { state, req } = setup();
    req.passes.push({ riderId: 'r-musa', reason: 'declined', at: START });
    expect(ids(matchRiders(state, req, START).eligible)).not.toContain('r-musa');
  });
});
