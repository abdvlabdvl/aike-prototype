import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../../data/api';
import { emptyDraft, type RequestDraft } from '../../domain/validation';

interface DraftContextValue {
  ready: boolean;
  draft: RequestDraft;
  /** Idempotency key for this request: kept across retries so a resend never duplicates. */
  clientKey: string;
  update: (fn: (d: RequestDraft) => RequestDraft) => void;
  /** Start a fresh request, keeping the seller's details. */
  startOver: () => void;
}

const DraftContext = createContext<DraftContextValue | null>(null);

export function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Holds the request being written. Saved on this device after every change. */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<RequestDraft>(emptyDraft);
  const [clientKey, setClientKey] = useState('');

  useEffect(() => {
    let alive = true;
    void Promise.all([api.device.getDraft(), api.device.getSeller()]).then(([saved, seller]) => {
      if (!alive) return;
      if (saved) {
        setDraft(saved.draft);
        setClientKey(saved.key);
      } else {
        setDraft({ ...emptyDraft(), seller: { ...seller } });
        setClientKey(newKey());
      }
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback(
    (fn: (d: RequestDraft) => RequestDraft) => {
      setDraft((d) => {
        const next = fn(d);
        void api.device.saveDraft(next, clientKey);
        return next;
      });
    },
    [clientKey],
  );

  const startOver = useCallback(() => {
    void api.device.getSeller().then((seller) => {
      const fresh = { ...emptyDraft(), seller: { ...seller } };
      const key = newKey();
      setDraft(fresh);
      setClientKey(key);
      void api.device.clearDraft();
    });
  }, []);

  const value = useMemo(
    () => ({ ready, draft, clientKey, update, startOver }),
    [ready, draft, clientKey, update, startOver],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('useDraft must be used inside DraftProvider');
  return ctx;
}
