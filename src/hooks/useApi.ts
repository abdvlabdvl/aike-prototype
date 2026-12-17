import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ApiError, NetworkError, api } from '../data/api';
import { t } from '../i18n';

/**
 * Loads data through the data module and reloads whenever anything changes,
 * in this tab or another. Keeps the last data while reloading, so the screen
 * does not flash.
 */
export function useApiData<T>(loader: () => Promise<T>, deps: readonly unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const latest = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => api.subscribe(() => setVersion((v) => v + 1)), []);

  // New page (for example another request ID): drop the old data at once, so
  // the previous record is never shown under the new address.
  const depsKey = JSON.stringify(deps);
  const lastDeps = useRef(depsKey);
  if (lastDeps.current !== depsKey) {
    lastDeps.current = depsKey;
    setData(undefined);
  }

  useEffect(() => {
    const id = ++latest.current;
    setLoading(true);
    loaderRef
      .current()
      .then((d) => {
        if (id !== latest.current) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (id === latest.current) setError(e);
      })
      .finally(() => {
        if (id === latest.current) setLoading(false);
      });
  }, [version, ...deps]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, loading, reload };
}

/** The demo clock, refreshed every few seconds and on every change. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => api.now());
  useEffect(() => {
    const tick = () => setNow(api.now());
    const id = window.setInterval(tick, intervalMs);
    const unsub = api.subscribe(tick);
    return () => {
      window.clearInterval(id);
      unsub();
    };
  }, [intervalMs]);
  return now;
}

export function errorMessage(e: unknown): string {
  if (e instanceof NetworkError) return t.common.notSentOffline;
  if (e instanceof ApiError) {
    if (e.code === 'paused') return t.errors.paused;
    return t.errors.actionFailed;
  }
  return t.common.notSentGeneric;
}

export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** Runs a write, tracking whether it is in progress and any plain-language error. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<ActionResult<T>> => {
    setPending(true);
    setError(null);
    try {
      const value = await fn();
      return { ok: true, value };
    } catch (e) {
      setError(errorMessage(e));
      return { ok: false, error: e };
    } finally {
      setPending(false);
    }
  }, []);
  return { run, pending, error, setError };
}

/**
 * When an action replaces the content that had focus (for example a button
 * that disappears after it is pressed), move focus to a heading instead of
 * leaving it on the page body. Does nothing if focus is still somewhere useful,
 * so changes made in another tab never steal focus.
 */
export function useFocusWhenLost<T extends HTMLElement>(ref: RefObject<T | null>, key: unknown) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body) ref.current?.focus();
  }, [key, ref]);
}
