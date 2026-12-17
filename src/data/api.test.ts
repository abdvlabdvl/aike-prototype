import { beforeEach, describe, expect, it } from 'vitest';
import { PRIVATE_KEYS, deepKeys } from '../domain/privacy';
import { slotsFor } from '../domain/time';
import type { NewRequestInput } from '../domain/types';
import { ApiError, NetworkError, STORAGE_KEYS, createApi, memoryStorage, type Api } from './api';
import type { KV } from './clock';

// Real time fixed at 17 Dec 2026, 09:00; the demo clock starts at 2:00 pm.
let realNow = new Date(2026, 11, 17, 9, 0).getTime();
const clockFn = () => realNow;
const MIN = 60_000;

let kv: KV;
let api: Api;

function makeApi(storage: KV = kv) {
  return createApi({ storage, delayMs: 0, realNow: clockFn });
}

function input(overrides: Partial<NewRequestInput> = {}): NewRequestInput {
  const now = api.now();
  return {
    pickup: { lga: 'gwale', area: 'Goron Dutse', landmark: 'House 3, green gate' },
    dropoff: { lga: 'nassarawa', area: 'Bompai', landmark: 'Opposite the filling station' },
    itemType: 'accessories',
    description: 'Beaded bag',
    customerPhone: '08000000201',
    neededBy: slotsFor(now).find((s) => new Date(s).getHours() === 17) ?? 0,
    payer: 'seller',
    seller: { businessName: "Zainab's Corner", whatsapp: '08000000001' },
    consent: { itemRules: true, shareDetails: true, at: now },
    ...overrides,
  };
}

/** Create S1, offer to Musa and have him accept. */
async function acceptedRequest() {
  const { id } = await api.seller.createRequest(input(), 'key-1');
  await api.ops.offerToRider(id, 'r-musa', true);
  await api.rider.accept(id, 'r-musa');
  return id;
}

beforeEach(() => {
  realNow = new Date(2026, 11, 17, 9, 0).getTime();
  kv = memoryStorage();
  api = makeApi();
});

describe('data module basics', () => {
  it('starts the demo clock at 2:00 pm and loads the sample data', async () => {
    expect(new Date(api.now()).getHours()).toBe(14);
    expect(new Date(api.now()).getMinutes()).toBe(0);
    const list = await api.seller.listRequests();
    expect(list.map((r) => r.status).sort()).toEqual(['delivered', 'needs_price', 'picked_up', 'waiting']);
    const riders = await api.ops.listRiders();
    expect(riders).toHaveLength(5);
    expect(riders.filter((r) => r.verified)).toHaveLength(4);
  });

  it('starts from sample data when storage is corrupt (no crash)', async () => {
    kv.setItem(STORAGE_KEYS.state, '{not json');
    kv.setItem(STORAGE_KEYS.clock, 'garbage');
    const fresh = makeApi();
    expect((await fresh.seller.listRequests())).toHaveLength(4);
    kv.setItem(STORAGE_KEYS.state, JSON.stringify({ version: 1, requests: [{ id: 'x', status: 'bogus' }] }));
    expect((await makeApi().seller.listRequests())).toHaveLength(4);
  });

  it('works in memory when storage throws on every call', async () => {
    const broken: KV = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const b = makeApi(broken);
    const { id } = await b.seller.createRequest(input(), 'k');
    expect(id).toBe('AK-1042');
    expect(b.storageMode).toBe('memory');
  });

  it('keeps the demo clock still while no tab is open', () => {
    realNow += 10 * MIN;
    expect(new Date(api.now()).getMinutes()).toBe(10);
    // Close everything for an hour, then open again.
    realNow += 60 * MIN;
    const reopened = makeApi();
    expect(new Date(reopened.now()).getHours()).toBe(14);
  });
});

describe('sending a request', () => {
  it('S1: valid Gwale to Nassarawa request is priced and queued for a rider', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    const view = await api.seller.getRequest(id);
    expect(view?.price).toBe(1500);
    expect(view?.status).toBe('waiting');
    expect(view?.rider).toBeNull();
    expect(view?.customerCode).toBeNull();
    const queue = await api.ops.getQueue();
    const riderGroup = queue.groups.find((g) => g.group === 'rider');
    expect(riderGroup?.entries.map((e) => e.request.id)).toContain(id);
  });

  it('S4: retry with the same key does not create a duplicate', async () => {
    await api.demo.setOffline(true);
    await expect(api.seller.createRequest(input(), 'same-key')).rejects.toBeInstanceOf(NetworkError);
    await api.demo.setOffline(false);
    const a = await api.seller.createRequest(input(), 'same-key');
    const b = await api.seller.createRequest(input(), 'same-key');
    expect(a.id).toBe(b.id);
    expect(b.duplicate).toBe(true);
    expect((await api.seller.listRequests()).filter((r) => r.id === a.id)).toHaveLength(1);
  });

  it('S3: rejects an invalid customer phone in the data module too', async () => {
    await expect(api.seller.createRequest(input({ customerPhone: '12345' }), 'k')).rejects.toMatchObject({
      code: 'invalid_input',
      errors: { customerPhone: 'phoneInvalid' },
    });
  });

  it('S5: rejects items Aike does not carry', async () => {
    await expect(api.seller.createRequest(input({ itemType: 'medicines' }), 'k')).rejects.toMatchObject({
      errors: { itemType: 'itemNotAccepted' },
    });
  });

  it('requires both consent boxes and stores the consent time', async () => {
    await expect(
      api.seller.createRequest(input({ consent: { itemRules: true, shareDetails: false, at: null } }), 'k'),
    ).rejects.toMatchObject({ errors: { 'consent.shareDetails': 'consentShare' } });
    const at = api.now();
    const { id } = await api.seller.createRequest(input({ consent: { itemRules: true, shareDetails: true, at } }), 'k2');
    expect((await api.seller.getRequest(id))?.consentAt).toBe(at);
  });

  it('S2: no set price -> operator price -> seller accepts or declines', async () => {
    const { id } = await api.seller.createRequest(input({ dropoff: { lga: 'dawakin_kudu', area: 'Town', landmark: 'Clinic' } }), 'k');
    expect((await api.seller.getRequest(id))?.status).toBe('needs_price');
    await expect(api.ops.confirmPrice(id, 99)).rejects.toMatchObject({ code: 'invalid_price' });
    await api.ops.confirmPrice(id, 2500);
    expect((await api.seller.getRequest(id))?.price).toBe(2500);
    await api.seller.respondToPrice(id, true);
    expect((await api.seller.getRequest(id))?.status).toBe('waiting');

    const second = await api.seller.createRequest(input({ pickup: { lga: 'not_sure', area: 'X', landmark: 'Y' } }), 'k2');
    await api.ops.confirmPrice(second.id, 2000);
    await api.seller.respondToPrice(second.id, false);
    expect((await api.seller.getRequest(second.id))?.status).toBe('declined');
  });

  it('rejects moves that are not in the status table', async () => {
    await expect(api.ops.recordPickup('AK-1041')).rejects.toMatchObject({ code: 'invalid_transition' });
    await expect(api.seller.respondToPrice('AK-1041', true)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('privacy rule', () => {
  it('an offered rider sees only areas, item type, time and fee', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.ops.offerToRider(id, 'r-musa', true);
    const jobs = await api.rider.getJobs('r-musa');
    expect(jobs?.offers).toHaveLength(1);
    const offer = jobs!.offers[0]!;
    expect(Object.keys(offer).sort()).toEqual(
      ['dropoff', 'expiresAt', 'fee', 'itemType', 'kind', 'neededBy', 'offeredAt', 'payer', 'pickup', 'requestId'].sort(),
    );
    expect(Object.keys(offer.pickup).sort()).toEqual(['area', 'lga']);
    const keys = deepKeys(jobs);
    for (const k of PRIVATE_KEYS) expect(keys.has(k)).toBe(false);
    expect(JSON.stringify(jobs)).not.toContain('08000000201');
    expect(JSON.stringify(jobs)).not.toContain('green gate');
  });

  it('other riders see nothing about the job', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.ops.offerToRider(id, 'r-musa', true);
    const other = await api.rider.getJobs('r-aminu');
    expect(JSON.stringify(other)).not.toContain(id);
  });

  it('the assigned rider gets the customer phone and exact addresses, never the code', async () => {
    const id = await acceptedRequest();
    const jobs = await api.rider.getJobs('r-musa');
    const job = jobs!.active[0]!;
    expect(job.customerPhone).toBe('08000000201');
    expect(job.pickup.landmark).toBe('House 3, green gate');
    expect(job.dropoff.landmark).toBe('Opposite the filling station');
    const code = (await api.seller.getRequest(id))!.customerCode!;
    expect(deepKeys(jobs).has('customerCode')).toBe(false);
    expect(JSON.stringify(jobs)).not.toContain(`"${code}"`);
  });

  it('S11: after reassignment the first rider loses the details at once', async () => {
    const id = await acceptedRequest();
    await api.ops.reassign(id, 'missed_pickup');
    const first = await api.rider.getJobs('r-musa');
    expect(first?.active).toHaveLength(0);
    expect(first?.offers).toHaveLength(0);
    const keys = deepKeys(first);
    for (const k of PRIVATE_KEYS) expect(keys.has(k)).toBe(false);
    expect(JSON.stringify(first)).not.toContain('08000000201');
    expect(first?.past.find((p) => p.requestId === id)?.outcome).toBe('reassigned');

    // The new rider gets them; the first rider still does not.
    await api.ops.offerToRider(id, 'r-aminu', false);
    await api.ops.recordRiderAnswer(id, 'r-aminu', true);
    const second = await api.rider.getJobs('r-aminu');
    expect(second?.active[0]?.customerPhone).toBe('08000000201');
    expect(JSON.stringify(await api.rider.getJobs('r-musa'))).not.toContain('08000000201');
    const seller = await api.seller.getRequest(id);
    expect(seller?.rider?.id).toBe('r-aminu');
    expect(seller?.reassigned).toBe(true);
  });

  it('a rider who cancels loses the details too', async () => {
    const id = await acceptedRequest();
    await api.rider.cancel(id, 'r-musa');
    expect(JSON.stringify(await api.rider.getJobs('r-musa'))).not.toContain('08000000201');
    expect((await api.seller.getRequest(id))?.status).toBe('waiting');
  });

  it('the seller sees no rider before acceptance (no false promises)', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.ops.offerToRider(id, 'r-musa', true);
    const view = await api.seller.getRequest(id);
    expect(view?.rider).toBeNull();
    expect(view?.pickupWindow).toBeNull();
  });
});

describe('matching and timing', () => {
  it('notice mode: offering a motorcycle rider needs the route check', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await expect(api.ops.offerToRider(id, 'r-musa', false)).rejects.toMatchObject({ code: 'route_check_needed' });
  });

  it('S8: a rider with an expired check cannot be offered a job', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await expect(api.ops.offerToRider(id, 'r-kabiru', true)).rejects.toMatchObject({ code: 'not_eligible' });
    const view = await api.ops.getRequest(id);
    expect(view?.match?.eligible.map((c) => c.rider.id)).not.toContain('r-kabiru');
  });

  it('S9: an unanswered offer returns to the queue after 10 minutes', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.ops.offerToRider(id, 'r-musa', true);
    realNow += 9 * MIN;
    expect((await api.ops.getRequest(id))?.request.status).toBe('offered');
    realNow += 2 * MIN;
    const view = await api.ops.getRequest(id);
    expect(view?.request.status).toBe('waiting');
    expect(view?.match?.eligible.map((c) => c.rider.id)).not.toContain('r-musa');
    await expect(api.rider.accept(id, 'r-musa')).rejects.toMatchObject({ code: 'offer_gone' });
  });

  it('S9: a declined offer returns to the queue', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.ops.offerToRider(id, 'r-musa', true);
    await api.rider.decline(id, 'r-musa');
    const queue = await api.ops.getQueue();
    expect(queue.groups.find((g) => g.group === 'rider')?.entries.find((e) => e.request.id === id)?.request.status).toBe('waiting');
  });

  it('S7: no rider -> next slot or customer collects', async () => {
    const { id } = await api.seller.createRequest(input(), 'key-1');
    await api.demo.setAllBusy(true);
    expect((await api.ops.getRequest(id))?.match?.eligible).toHaveLength(0);
    await api.ops.markNoRider(id);
    const before = (await api.seller.getRequest(id))!.neededBy;
    await api.seller.chooseAfterNoRider(id, 'next_slot');
    const after = await api.seller.getRequest(id);
    expect(after?.status).toBe('waiting');
    expect(after!.neededBy).toBeGreaterThan(before);
    await api.ops.markNoRider(id);
    await api.seller.chooseAfterNoRider(id, 'customer_collects');
    expect((await api.seller.getRequest(id))?.status).toBe('customer_collects');
  });

  it('S12: picked-up request with no update for over 60 minutes is flagged', async () => {
    const queue = await api.ops.getQueue();
    expect(queue.groups.find((g) => g.group === 'overdue')?.entries.map((e) => e.request.id)).toEqual(['AK-1040']);
    await api.ops.recordUpdate('AK-1040');
    const after = await api.ops.getQueue();
    expect(after.groups.find((g) => g.group === 'overdue')?.entries).toHaveLength(0);
  });

  it('flags a missed pickup when the 30-minute window passes', async () => {
    const id = await acceptedRequest();
    realNow += 31 * MIN;
    const queue = await api.ops.getQueue();
    expect(queue.groups.find((g) => g.group === 'missed_pickup')?.entries.map((e) => e.request.id)).toEqual([id]);
  });
});

describe('codes, incidents and rating', () => {
  async function pickedUp() {
    const id = await acceptedRequest();
    await api.rider.markPickedUp(id, 'r-musa');
    const code = (await api.seller.getRequest(id))!.customerCode!;
    return { id, code };
  }

  it('S13: the right code marks the delivery as delivered', async () => {
    const { id, code } = await pickedUp();
    expect(await api.rider.submitCode(id, 'r-musa', code)).toEqual({ result: 'correct' });
    expect((await api.seller.getRequest(id))?.status).toBe('delivered');
  });

  it('S14: three wrong codes lock entry and flag the operator', async () => {
    const { id, code } = await pickedUp();
    const wrong = code === '0000' ? '1111' : '0000';
    expect(await api.rider.submitCode(id, 'r-musa', wrong)).toEqual({ result: 'wrong', attemptsLeft: 2 });
    expect(await api.rider.submitCode(id, 'r-musa', wrong)).toEqual({ result: 'wrong', attemptsLeft: 1 });
    expect(await api.rider.submitCode(id, 'r-musa', wrong)).toEqual({ result: 'locked' });
    expect(await api.rider.submitCode(id, 'r-musa', code)).toEqual({ result: 'locked' });
    expect((await api.seller.getRequest(id))?.status).toBe('picked_up');
    const queue = await api.ops.getQueue();
    expect(queue.groups.find((g) => g.group === 'code_locked')?.entries.map((e) => e.request.id)).toEqual([id]);
    expect((await api.rider.getJobs('r-musa'))?.active[0]?.codeLocked).toBe(true);
    await api.ops.unlockCode(id);
    expect(await api.ops.submitCode(id, code)).toEqual({ result: 'correct' });
  });

  it('only the assigned rider can enter a code', async () => {
    const { id, code } = await pickedUp();
    await expect(api.rider.submitCode(id, 'r-aminu', code)).rejects.toMatchObject({ code: 'not_your_job' });
  });

  it('S15: a report is saved with the delivery ID and a failed send can be retried once', async () => {
    await api.demo.setOffline(true);
    await expect(api.reportIncident('AK-1038', { type: 'damaged', details: 'Lid cracked' }, 'r1')).rejects.toBeInstanceOf(NetworkError);
    await api.demo.setOffline(false);
    const first = await api.reportIncident('AK-1038', { type: 'damaged', details: 'Lid cracked' }, 'r1');
    const again = await api.reportIncident('AK-1038', { type: 'damaged', details: 'Lid cracked' }, 'r1');
    expect(again.id).toBe(first.id);
    const incidents = await api.listIncidents('AK-1038');
    expect(incidents).toHaveLength(1);
    expect(incidents[0]?.requestId).toBe('AK-1038');
  });

  it('lost goods pause new requests until the operator resumes after review', async () => {
    await api.reportIncident('AK-1040', { type: 'lost', details: 'Rider says package is gone' }, 'r2');
    expect((await api.seller.getIntake()).paused).toBe(true);
    await expect(api.seller.createRequest(input(), 'k')).rejects.toMatchObject({ code: 'paused' });
    await expect(api.ops.resumeIntake(false)).rejects.toMatchObject({ code: 'not_reviewed' });
    await api.ops.resumeIntake(true);
    expect((await api.seller.getIntake()).paused).toBe(false);
    expect((await api.listIncidents('AK-1040'))[0]?.status).toBe('reviewed');
  });

  it('S16: rating is saved after delivery only, and skipping records "none"', async () => {
    await expect(api.seller.rate('AK-1041', 5)).rejects.toMatchObject({ code: 'not_delivered' });
    await api.seller.rate('AK-1038', 'none');
    expect((await api.seller.getRequest('AK-1038'))?.rating?.value).toBe('none');
    const { id, code } = await pickedUp();
    await api.rider.submitCode(id, 'r-musa', code);
    await api.seller.rate(id, 4);
    expect((await api.seller.getRequest(id))?.rating?.value).toBe(4);
    await expect(api.seller.rate(id, 5)).rejects.toMatchObject({ code: 'already_rated' });
  });

  it('every status update creates a ready-written WhatsApp message with no phone number in it', async () => {
    const { id, code } = await pickedUp();
    await api.rider.submitCode(id, 'r-musa', code);
    const view = await api.seller.getRequest(id);
    expect(view?.messages.length).toBe(3);
    for (const m of view!.messages) {
      expect(m.text).toContain('prototype');
      expect(m.text).not.toMatch(/\d{11}/);
    }
  });
});
