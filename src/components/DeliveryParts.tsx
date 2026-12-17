import { useEffect, useRef, useState } from 'react';
import { CHECK_EXPIRY_WARNING_DAYS } from '../config/pilot';
import { NetworkError, api } from '../data/api';
import type { CheckState } from '../domain/eligibility';
import { formatNaira, waLink } from '../domain/format';
import { formatPhone } from '../domain/phone';
import type { RiderPublicProfile } from '../domain/privacy';
import { DAY, formatDate, formatTime } from '../domain/time';
import type { HistoryEntry, IncidentType, Incident } from '../domain/types';
import { errorMessage, useAction, useFocusWhenLost } from '../hooks/useApi';
import { t } from '../i18n';
import { newKey } from '../views/seller/draft';
import { ErrorSummary, RadioGroup } from './Fields';
import { Icon } from './Icon';
import { Notice } from './Notice';

export const firstName = (name: string) => name.split(' ')[0] ?? name;

/* ---------------- Rider profile ---------------- */

export function RiderProfileCard({ rider, title }: { rider: RiderPublicProfile; title?: string }) {
  return (
    <section className="card" aria-labelledby={`rider-${rider.id}`}>
      {title ? <h2>{title}</h2> : null}
      <div className="rider-head">
        <span className="avatar" aria-hidden="true">
          {rider.initials}
        </span>
        <div>
          <h3 id={`rider-${rider.id}`}>{rider.name}</h3>
          <span className="muted">{t.vehicle[rider.vehicle]}</span>
        </div>
      </div>
      <p className="figures rider-phone">{t.seller.riderPhone(formatPhone(rider.phone))}</p>
      <p className="row checks-heading">
        <Icon name="shield" />
        <strong>{t.seller.riderChecked}</strong>
      </p>
      <ul className="check-list">
        {rider.checks.map((c) => (
          <li key={c.check} className="check-ok">
            <Icon name="check" />
            <span>
              <span className="check-name">{t.checks[c.check]}</span>
              <span className="muted">{t.checkState.valid(formatDate(c.expiresAt))}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Each check with its state and date, for the operator and rider views. */
export function CheckList({ checks, now }: { checks: CheckState[]; now: number }) {
  return (
    <ul className="check-list">
      {checks.map((c) => {
        if (c.state === 'missing') {
          return (
            <li key={c.check} className="check-bad">
              <Icon name="x" />
              <span>
                <span className="check-name">{t.checks[c.check]}</span>
                {t.checkState.missing}
              </span>
            </li>
          );
        }
        if (c.state === 'expired') {
          return (
            <li key={c.check} className="check-bad">
              <Icon name="x" />
              <span>
                <span className="check-name">{t.checks[c.check]}</span>
                {t.checkState.expired(formatDate(c.expiresAt))}
              </span>
            </li>
          );
        }
        const soon = c.expiresAt - now < CHECK_EXPIRY_WARNING_DAYS * DAY;
        return (
          <li key={c.check} className={soon ? 'check-soon' : 'check-ok'}>
            <Icon name={soon ? 'alert' : 'check'} />
            <span>
              <span className="check-name">{t.checks[c.check]}</span>
              <span className={soon ? undefined : 'muted'}>
                {soon ? t.checkState.expiresSoon(formatDate(c.expiresAt)) : t.checkState.valid(formatDate(c.expiresAt))}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- WhatsApp messages ---------------- */

export function WhatsAppLink({ text, label }: { text: string; label: string }) {
  return (
    <a className="btn btn-secondary" href={waLink(text)} target="_blank" rel="noopener noreferrer">
      <Icon name="message" />
      {label}
      <span className="sr-only"> {t.common.opensNewTab}</span>
    </a>
  );
}

export interface MessageItem {
  id: string;
  text: string;
  createdAt: number;
  sentAt: number | null;
}

/** Messages the operator sends by hand: ready-written text, Open in WhatsApp, Mark as sent. */
export function OpsMessages({ requestId, messages }: { requestId: string; messages: MessageItem[] }) {
  const { run, pending, error } = useAction();
  if (messages.length === 0) return <p className="muted">{t.ops.messagesEmpty}</p>;
  const ordered = [...messages].sort((a, b) => Number(a.sentAt !== null) - Number(b.sentAt !== null) || b.createdAt - a.createdAt);
  return (
    <div>
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
      {ordered.map((m) => (
        <div className="msg" key={m.id}>
          <pre className="msg-text">{m.text}</pre>
          <div className="btn-row">
            <WhatsAppLink text={m.text} label={t.ops.openWhatsApp} />
            {m.sentAt === null ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() => void run(() => api.ops.markMessageSent(requestId, m.id))}
              >
                <Icon name="check" />
                {t.ops.markSent}
              </button>
            ) : (
              <p className="msg-meta row">
                <Icon name="check" />
                {t.ops.sentAt(formatTime(m.sentAt))}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SellerMessages({ messages }: { messages: MessageItem[] }) {
  if (messages.length === 0) return <p className="muted">{t.seller.messagesEmpty}</p>;
  return (
    <div>
      {[...messages].reverse().map((m) => (
        <div className="msg" key={m.id}>
          <pre className="msg-text">{m.text}</pre>
          <p className="msg-meta row">
            <Icon name={m.sentAt ? 'check' : 'clock'} />
            {m.sentAt ? t.seller.messageSent(formatTime(m.sentAt)) : t.seller.messageNotSent}
          </p>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Timeline ---------------- */

const SELLER_HIDDEN: HistoryEntry['type'][] = ['offered', 'rider_declined', 'rider_no_answer', 'update_recorded'];

export function historyText(e: HistoryEntry, nameOf: (id: string) => string, audience: 'seller' | 'ops'): string {
  switch (e.type) {
    case 'created':
      return t.history.created;
    case 'price_requested':
      return t.history.price_requested;
    case 'price_sent':
      return t.history.price_sent(formatNaira(e.amount));
    case 'price_accepted':
      return t.history.price_accepted;
    case 'price_declined':
      return t.history.price_declined;
    case 'offered':
      return t.history.offered(nameOf(e.riderId));
    case 'rider_accepted':
      return t.history.rider_accepted(nameOf(e.riderId), audience === 'ops' && e.by === 'operator');
    case 'rider_declined':
      return t.history.rider_declined(nameOf(e.riderId), e.by === 'operator');
    case 'rider_no_answer':
      return t.history.rider_no_answer(nameOf(e.riderId));
    case 'reassigned':
      return t.history.reassigned(nameOf(e.riderId), e.reason);
    case 'picked_up':
      return t.history.picked_up(nameOf(e.riderId));
    case 'update_recorded':
      return t.history.update_recorded;
    case 'code_wrong':
      return t.history.code_wrong(e.attemptsLeft);
    case 'code_locked':
      return t.history.code_locked;
    case 'code_unlocked':
      return t.history.code_unlocked;
    case 'delivered':
      return t.history.delivered;
    case 'no_rider':
      return t.history.no_rider;
    case 'next_slot':
      return t.history.next_slot(formatTime(e.neededBy));
    case 'retry_matching':
      return t.history.retry_matching;
    case 'customer_collects':
      return t.history.customer_collects;
    case 'incident':
      return t.history.incident;
    case 'rated':
      return t.history.rated(e.value);
  }
}

export function Timeline({
  entries,
  nameOf,
  audience,
}: {
  entries: HistoryEntry[];
  nameOf: (id: string) => string;
  audience: 'seller' | 'ops';
}) {
  const shown = audience === 'seller' ? entries.filter((e) => !SELLER_HIDDEN.includes(e.type)) : entries;
  return (
    <ol className="timeline">
      {[...shown].reverse().map((e, i) => (
        <li key={`${e.at}-${i}`}>
          <time>{formatTime(e.at)}</time>
          <span>{historyText(e, nameOf, audience)}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- Incident report (F8) ---------------- */

const INCIDENT_TYPES: IncidentType[] = ['lost', 'damaged', 'no_show', 'other'];

export function IncidentList({ incidents }: { incidents: Incident[] }) {
  if (incidents.length === 0) return null;
  return (
    <ul className="stack-sm plain-list">
      {incidents.map((i) => (
        <li key={i.id} className="card">
          <p className="row spread tight">
            <strong>{t.incident.reportLine(t.incident.types[i.type], formatTime(i.reportedAt))}</strong>
            <span className={`tag ${i.status === 'open' ? 'tag-attention' : 'tag-closed'}`}>
              <Icon name={i.status === 'open' ? 'alert' : 'check'} />
              {i.status === 'open' ? t.incident.statusOpen : t.incident.statusReviewed}
            </span>
          </p>
          <p className="muted figures flush">
            {i.id}: {i.details}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Report a problem. The entries are kept on this device, so if sending fails
 * the report is not lost and Retry sends it once (same key).
 */
export function IncidentForm({ requestId, by, onDone }: { requestId: string; by: 'seller' | 'operator'; onDone?: () => void }) {
  const [type, setType] = useState<IncidentType | ''>('');
  const [details, setDetails] = useState('');
  const [key, setKey] = useState('');
  const [ready, setReady] = useState(false);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'failed' | 'sent'>('idle');
  const [failText, setFailText] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void api.device.getIncidentDraft(requestId).then((d) => {
      if (!alive) return;
      if (d) {
        setType(d.type);
        setDetails(d.details);
        setKey(d.key);
      } else setKey(newKey());
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [requestId]);

  useEffect(() => {
    if (state === 'failed' || state === 'sent') resultRef.current?.focus();
  }, [state]);

  const save = (next: { type: IncidentType | ''; details: string }) => {
    void api.device.saveIncidentDraft(requestId, { ...next, key });
  };

  const typeError = tried && !type ? t.incident.typeRequired : undefined;
  const detailsError = tried && !details.trim() ? t.incident.detailsRequired : undefined;
  const idType = `inc-type-${requestId}`;
  const idDetails = `inc-details-${requestId}`;

  async function submit() {
    setTried(true);
    if (!type) {
      document.getElementById(idType)?.focus();
      return;
    }
    if (!details.trim()) {
      document.getElementById(idDetails)?.focus();
      return;
    }
    setState('sending');
    try {
      const report = { type, details };
      if (by === 'seller') await api.reportIncident(requestId, report, key);
      else await api.ops.reportIncident(requestId, report, key);
      await api.device.clearIncidentDraft(requestId);
      setState('sent');
      setType('');
      setDetails('');
      setTried(false);
      setKey(newKey());
      onDone?.();
    } catch (e) {
      setFailText(e instanceof NetworkError ? t.incident.draftKept : errorMessage(e));
      setState('failed');
    }
  }

  if (!ready) return null;

  return (
    <form
      noValidate
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (state !== 'sending') void submit();
      }}
    >
      <p className="muted">{t.incident.intro(requestId)}</p>
      <ErrorSummary
        items={[
          ...(typeError ? [{ id: idType, message: typeError }] : []),
          ...(detailsError ? [{ id: idDetails, message: detailsError }] : []),
        ]}
      />
      <RadioGroup
        id={idType}
        name={idType}
        label={t.incident.type}
        value={type}
        error={typeError}
        options={INCIDENT_TYPES.map((v) => ({ value: v, label: t.incident.types[v] }))}
        onChange={(v) => {
          setType(v);
          save({ type: v, details });
        }}
      />
      {type === 'lost' ? (
        <Notice tone="attention">
          <p>{t.incident.lostNote}</p>
        </Notice>
      ) : null}
      <div className={`field${detailsError ? ' field-invalid' : ''}`}>
        <label className="field-label" htmlFor={idDetails}>
          {t.incident.details}
        </label>
        {detailsError ? (
          <span className="field-error" id={`${idDetails}-error`}>
            <Icon name="alert" />
            {detailsError}
          </span>
        ) : null}
        <textarea
          id={idDetails}
          className="input"
          rows={3}
          maxLength={300}
          value={details}
          aria-invalid={detailsError ? true : undefined}
          aria-describedby={detailsError ? `${idDetails}-error` : undefined}
          onChange={(e) => {
            setDetails(e.target.value);
            save({ type, details: e.target.value });
          }}
        />
      </div>
      <div ref={resultRef} tabIndex={-1}>
        {state === 'failed' ? (
          <Notice tone="error" title={t.common.notSent} role="alert">
            <p>{failText}</p>
          </Notice>
        ) : null}
        {state === 'sent' ? (
          <Notice tone="success" role="status">
            <p>{t.incident.sent}</p>
          </Notice>
        ) : null}
      </div>
      <button type="submit" className="btn btn-primary btn-block" aria-disabled={state === 'sending' || undefined}>
        {state === 'sending' ? t.common.sending : state === 'failed' ? t.common.retry : t.incident.send}
      </button>
    </form>
  );
}

/* ---------------- Rating (F9) ---------------- */

export function RatingForm({ requestId, rating }: { requestId: string; rating: { value: number | 'none' } | null }) {
  const [value, setValue] = useState<string>('');
  const [tried, setTried] = useState(false);
  const { run, pending, error } = useAction();
  const id = `rating-${requestId}`;
  const resultRef = useRef<HTMLDivElement>(null);
  useFocusWhenLost(resultRef, rating ? rating.value : null);

  if (rating) {
    return (
      <div ref={resultRef} tabIndex={-1}>
        <Notice tone={rating.value === 'none' ? 'info' : 'success'} role="status">
          <p>{rating.value === 'none' ? t.rating.skipped : t.rating.saved(rating.value)}</p>
        </Notice>
      </div>
    );
  }

  const err = tried && !value ? t.rating.choose : undefined;
  return (
    <form
      noValidate
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!value) {
          document.getElementById(id)?.focus();
          return;
        }
        void run(() => api.seller.rate(requestId, Number(value)));
      }}
    >
      <fieldset className={`field${err ? ' field-invalid' : ''}`} aria-describedby={`${id}-hint`}>
        <legend className="field-label">{t.rating.title}</legend>
        <span className="field-hint" id={`${id}-hint`}>
          {t.rating.hint}
        </span>
        {err ? (
          <span className="field-error" role="alert">
            <Icon name="alert" />
            {err}
          </span>
        ) : null}
        <div className="rating-options">
          {[1, 2, 3, 4, 5].map((n) => (
            <label className="choice" key={n}>
              <input
                type="radio"
                id={n === 1 ? id : undefined}
                name={id}
                value={n}
                checked={value === String(n)}
                onChange={() => setValue(String(n))}
              />
              <span>
                <span className="rating-num">{n}</span> {t.rating.options[n - 1]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
      <div className="btn-row">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {t.rating.save}
        </button>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.seller.rate(requestId, 'none'))}>
          {t.rating.skip}
        </button>
      </div>
    </form>
  );
}
