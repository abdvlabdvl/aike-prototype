import { TIME_LIMITS } from '../config/pilot';
import { MINUTE, isSameDay } from './time';
import type { AppState, DeliveryRequest, Incident } from './types';

/** Queue groups in the order the operator should act on them. */
export const QUEUE_GROUPS = [
  'price',
  'rider',
  'missed_pickup',
  'overdue',
  'code_locked',
  'incident',
  'seller',
  'in_progress',
  'closed',
] as const;
export type QueueGroup = (typeof QUEUE_GROUPS)[number];

/** Groups that need the operator to do something. */
export const ACTION_GROUPS: readonly QueueGroup[] = [
  'price',
  'rider',
  'missed_pickup',
  'overdue',
  'code_locked',
  'incident',
];

export function isMissedPickup(req: DeliveryRequest, now: number): boolean {
  return req.status === 'accepted' && req.pickupWindow !== null && now > req.pickupWindow.end;
}

export function isUpdateOverdue(req: DeliveryRequest, now: number): boolean {
  return (
    req.status === 'picked_up' &&
    req.lastUpdateAt !== null &&
    now - req.lastUpdateAt > TIME_LIMITS.updateOverdueMinutes * MINUTE
  );
}

export function openIncidentsFor(state: AppState, requestId: string): Incident[] {
  return state.incidents.filter((i) => i.requestId === requestId && i.status === 'open');
}

/** The single most urgent group a request belongs to. */
export function groupOf(state: AppState, req: DeliveryRequest, now: number): QueueGroup | null {
  if (req.status === 'needs_price') return 'price';
  if (req.status === 'waiting' || req.status === 'offered') return 'rider';
  if (isMissedPickup(req, now)) return 'missed_pickup';
  if (isUpdateOverdue(req, now)) return 'overdue';
  if (req.codeLocked && req.status === 'picked_up') return 'code_locked';
  if (openIncidentsFor(state, req.id).length > 0) return 'incident';
  if (req.status === 'price_sent' || req.status === 'no_rider') return 'seller';
  if (req.status === 'accepted' || req.status === 'picked_up') return 'in_progress';
  if (isSameDay(req.statusAt, now)) return 'closed';
  return null;
}

export interface QueueEntry {
  request: DeliveryRequest;
  group: QueueGroup;
  unsentMessages: number;
}

export function buildQueue(state: AppState, now: number): { group: QueueGroup; entries: QueueEntry[] }[] {
  const byGroup = new Map<QueueGroup, QueueEntry[]>(QUEUE_GROUPS.map((g) => [g, []]));
  for (const request of state.requests) {
    const group = groupOf(state, request, now);
    if (!group) continue;
    byGroup.get(group)?.push({
      request,
      group,
      unsentMessages: request.messages.filter((m) => m.sentAt === null).length,
    });
  }
  return QUEUE_GROUPS.map((group) => {
    const entries = byGroup.get(group) ?? [];
    // Oldest first, except closed requests (newest first). Within "rider", unanswered offers go after waiting.
    entries.sort((a, b) => {
      if (group === 'closed') return b.request.statusAt - a.request.statusAt;
      if (group === 'rider') {
        const rank = (e: QueueEntry) => (e.request.status === 'waiting' ? 0 : 1);
        return rank(a) - rank(b) || a.request.statusAt - b.request.statusAt;
      }
      return a.request.statusAt - b.request.statusAt;
    });
    return { group, entries };
  });
}
