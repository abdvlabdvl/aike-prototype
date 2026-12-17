import { demoStartFor } from '../domain/time';

/** Storage the data module can use: localStorage, or an in-memory stand-in. */
export type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface ClockState {
  /** Demo time at the moment `realAt` was recorded. */
  demoAt: number;
  realAt: number;
  /** Last time any open tab confirmed it was still open. */
  lastSeen: number;
}

/** A tab that has not checked in for this long is treated as closed. */
const CLOSED_AFTER_MS = 15_000;
export const HEARTBEAT_MS = 5_000;

/**
 * The demo clock. It starts at 2:00 pm on first load and after each reset,
 * and only advances while the app is open in at least one tab. All tabs share
 * it through storage, so side-by-side views agree on the time.
 */
export function createClock(kv: KV, key: string, realNow: () => number = () => Date.now()) {
  let state: ClockState = load();

  function fresh(): ClockState {
    const now = realNow();
    return { demoAt: demoStartFor(now), realAt: now, lastSeen: now };
  }

  function readStored(): ClockState | null {
    try {
      const raw = kv.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        Number.isFinite((parsed as ClockState).demoAt) &&
        Number.isFinite((parsed as ClockState).realAt) &&
        Number.isFinite((parsed as ClockState).lastSeen)
      ) {
        return parsed as ClockState;
      }
    } catch {
      // Corrupt or blocked: start again below.
    }
    return null;
  }

  function load(): ClockState {
    const now = realNow();
    let s = readStored();
    if (!s) {
      s = fresh();
      persist(s);
      return s;
    }
    if (now - s.lastSeen > CLOSED_AFTER_MS || now < s.realAt) {
      // No tab was open: carry on from where the clock stopped.
      const stoppedAt = s.demoAt + Math.max(0, s.lastSeen - s.realAt);
      s = { demoAt: stoppedAt, realAt: now, lastSeen: now };
      persist(s);
    }
    return s;
  }

  function persist(s: ClockState) {
    try {
      kv.setItem(key, JSON.stringify(s));
    } catch {
      // Storage full or blocked: the clock still runs in memory.
    }
  }

  function demoNow(): number {
    return state.demoAt + (realNow() - state.realAt);
  }

  return {
    now: demoNow,
    /** Re-read after another tab changed the clock. */
    reload() {
      state = load();
    },
    heartbeat() {
      // Re-read first so a jump made in another tab is never overwritten.
      const stored = readStored();
      state = { ...(stored ?? state), lastSeen: realNow() };
      persist(state);
    },
    advance(minutes: number) {
      const now = realNow();
      state = { demoAt: demoNow() + minutes * 60_000, realAt: now, lastSeen: now };
      persist(state);
    },
    reset(): number {
      state = fresh();
      persist(state);
      return state.demoAt;
    },
  };
}

export type Clock = ReturnType<typeof createClock>;
