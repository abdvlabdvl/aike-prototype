import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { PRICES } from '../../config/pilot';
import { IncidentForm, IncidentList, OpsMessages, Timeline, firstName } from '../../components/DeliveryParts';
import { Icon } from '../../components/Icon';
import { Notice } from '../../components/Notice';
import { Slip } from '../../components/Slip';
import { StatusTag } from '../../components/StatusTag';
import { api, type OpsRequestView } from '../../data/api';
import type { CodeResult } from '../../domain/codes';
import type { MatchCandidate, Unavailable } from '../../domain/eligibility';
import { formatNaira } from '../../domain/format';
import { ruleAreaNames } from '../../domain/messages';
import { formatPhone } from '../../domain/phone';
import { isValidOperatorPrice } from '../../domain/price';
import { isFinal } from '../../domain/status';
import { MINUTE, formatTime, formatWindow, minutesBetween } from '../../domain/time';
import type { Rider } from '../../domain/types';
import { useAction, useApiData, useFocusWhenLost, useNow } from '../../hooks/useApi';
import { lgaLabel, t } from '../../i18n';

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <Notice tone="error" role="alert">
      <p>{error}</p>
    </Notice>
  );
}

function RiderLine({ rider }: { rider: Rider }) {
  return (
    <div className="rider-head">
      <span className="avatar" aria-hidden="true">
        {rider.initials}
      </span>
      <div>
        <h3>{rider.name}</h3>
        <span className="muted">
          {t.vehicle[rider.vehicle]} · {t.ops.basedIn(lgaLabel(rider.baseLga))}
        </span>
        <br />
        <span className="muted">{rider.hasSmartphone ? t.ops.hasSmartphone : t.ops.noSmartphone}</span>
      </div>
    </div>
  );
}

function unavailableText(u: Unavailable): string {
  switch (u.code) {
    case 'busy_demo':
      return t.unavailable.busy_demo;
    case 'on_job':
      return t.unavailable.on_job(u.requestId);
    case 'motorcycle_blocked':
      return t.unavailable.motorcycle_blocked;
    case 'passed':
      return u.reason === 'declined' ? t.unavailable.declined : t.unavailable.no_answer;
    case 'former_rider':
      return t.unavailable.former_rider;
  }
}

/* ---------------- Price ---------------- */

function ConfirmPrice({ id }: { id: string }) {
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(false);
  const { run, pending, error } = useAction();
  const amount = Number(value.replace(/[,\s₦]/g, ''));
  const invalid = !isValidOperatorPrice(amount);
  const err = tried && invalid ? t.ops.priceInvalid(formatNaira(PRICES.operatorMin), formatNaira(PRICES.operatorMax)) : undefined;
  return (
    <form
      noValidate
      className="stack-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (invalid) {
          document.getElementById('price-input')?.focus();
          return;
        }
        void run(() => api.ops.confirmPrice(id, amount));
      }}
    >
      <div className={`field${err ? ' field-invalid' : ''}`}>
        <label className="field-label" htmlFor="price-input">
          {t.ops.confirmPriceLabel}
        </label>
        <span className="field-hint" id="price-input-hint">
          {t.ops.confirmPriceHint(formatNaira(PRICES.operatorMin), formatNaira(PRICES.operatorMax))}
        </span>
        {err ? (
          <span className="field-error" id="price-input-error">
            <Icon name="alert" />
            {err}
          </span>
        ) : null}
        <input
          id="price-input"
          className="input input-price"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? 'price-input-hint price-input-error' : 'price-input-hint'}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <ErrorLine error={error} />
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {t.ops.confirmPrice}
      </button>
    </form>
  );
}

/* ---------------- Matching ---------------- */

function Candidate({ requestId, c }: { requestId: string; c: MatchCandidate }) {
  const [checked, setChecked] = useState(false);
  const [tried, setTried] = useState(false);
  const { run, pending, error } = useAction();
  const name = firstName(c.rider.name);
  const checkId = `route-check-${c.rider.id}`;
  const needCheckError = tried && c.needsRouteCheck && !checked;
  return (
    <div className="candidate">
      <RiderLine rider={c.rider} />
      <p className="row flush">
        <Icon name="shield" />
        {t.ops.allChecksValid}
      </p>
      {c.needsRouteCheck ? (
        <div className={`stack-sm${needCheckError ? ' field-invalid' : ''}`}>
          <p className="flush">{t.ops.motorcycleRules(ruleAreaNames(c.ruleLgas))}</p>
          {needCheckError ? (
            <span className="field-error" id={`${checkId}-error`}>
              <Icon name="alert" />
              {t.ops.routeCheckNeeded}
            </span>
          ) : null}
          <label className="choice" htmlFor={checkId}>
            <input
              id={checkId}
              type="checkbox"
              checked={checked}
              aria-invalid={needCheckError || undefined}
              aria-describedby={needCheckError ? `${checkId}-error` : undefined}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>{t.ops.routeCheck(name)}</span>
          </label>
        </div>
      ) : null}
      <ErrorLine error={error} />
      <button
        type="button"
        className="btn btn-primary"
        disabled={pending}
        onClick={() => {
          setTried(true);
          if (c.needsRouteCheck && !checked) {
            document.getElementById(checkId)?.focus();
            return;
          }
          void run(() => api.ops.offerToRider(requestId, c.rider.id, checked));
        }}
      >
        {t.ops.offerTo(name)}
      </button>
    </div>
  );
}

function Matching({ view }: { view: OpsRequestView }) {
  const { run, pending, error } = useAction();
  const match = view.match;
  if (!match) return null;
  return (
    <div className="stack">
      <h3>{t.ops.eligibleTitle}</h3>
      {match.eligible.length === 0 ? (
        <Notice tone="attention" role="status">
          <p>{t.ops.eligibleNone}</p>
        </Notice>
      ) : (
        <div>
          {match.eligible.map((c) => (
            <Candidate key={c.rider.id} requestId={view.request.id} c={c} />
          ))}
        </div>
      )}
      {match.unavailable.length > 0 ? (
        <div>
          <h3>{t.ops.unavailableTitle}</h3>
          <ul className="plain-list stack-sm">
            {match.unavailable.map((u) => (
              <li key={u.rider.id} className="row">
                <span className="avatar avatar-muted small" aria-hidden="true">
                  {u.rider.initials}
                </span>
                <span>
                  <strong>{u.rider.name}</strong>
                  <br />
                  <span className="muted">{unavailableText(u.reason)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {match.hiddenCount > 0 ? (
        <p className="muted">
          {t.ops.hiddenNote(match.hiddenCount)} <Link to="/ops/riders">{t.ops.seeRiders}</Link>
        </p>
      ) : null}
      <ErrorLine error={error} />
      <button type="button" className="btn btn-danger" disabled={pending} onClick={() => void run(() => api.ops.markNoRider(view.request.id))}>
        {t.ops.markNoRider}
      </button>
    </div>
  );
}

/* ---------------- Offered ---------------- */

function Offered({ view, now }: { view: OpsRequestView; now: number }) {
  const { run, pending, error } = useAction();
  const [copied, setCopied] = useState(false);
  const r = view.request;
  const rider = view.offeredRider;
  if (!rider || !r.offer) return null;
  const name = firstName(rider.name);
  const left = Math.ceil((r.offer.expiresAt - now) / MINUTE);
  return (
    <div className="stack">
      <RiderLine rider={rider} />
      <p className="flush">
        <time>{t.ops.offeredTo(name, formatTime(r.offer.offeredAt))}</time>
        <br />
        <strong>
          <time>{t.ops.answerBy(formatTime(r.offer.expiresAt), t.common.minutesLeft(left))}</time>
        </strong>
      </p>
      <ErrorLine error={error} />
      <div className="btn-row">
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.ops.recordRiderAnswer(r.id, rider.id, true))}>
          {t.ops.recordAccepted(name)}
        </button>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.recordRiderAnswer(r.id, rider.id, false))}>
          {t.ops.recordDeclined(name)}
        </button>
      </div>
      {view.offerSms ? (
        <div className="stack-sm">
          <h3>{t.ops.smsTitle}</h3>
          <pre className="sms">{view.offerSms}</pre>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(view.offerSms ?? '')
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
            }}
          >
            <Icon name="copy" />
            {copied ? t.common.copied : t.common.copyText}
          </button>
        </div>
      ) : null}
      <button type="button" className="btn btn-danger" disabled={pending} onClick={() => void run(() => api.ops.markNoRider(r.id))}>
        {t.ops.markNoRider}
      </button>
    </div>
  );
}

/* ---------------- Accepted and picked up ---------------- */

function Accepted({ view }: { view: OpsRequestView }) {
  const { run, pending, error } = useAction();
  const r = view.request;
  const rider = view.assignedRider;
  return (
    <div className="stack">
      {rider ? <RiderLine rider={rider} /> : null}
      {r.pickupWindow ? (
        <p className="flush">
          <time>{t.ops.pickupWindow(formatWindow(r.pickupWindow))}</time>
        </p>
      ) : null}
      <ErrorLine error={error} />
      <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.ops.recordPickup(r.id))}>
        {t.ops.recordPickup}
      </button>
      <div className="stack-sm">
        <h3>{t.ops.reassignTitle}</h3>
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.reassign(r.id, 'rider_cancelled'))}>
            {t.ops.reassignCancelled}
          </button>
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.reassign(r.id, 'missed_pickup'))}>
            {t.ops.reassignMissed}
          </button>
        </div>
      </div>
    </div>
  );
}

function PickedUp({ view }: { view: OpsRequestView }) {
  const { run, pending, error } = useAction();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<CodeResult | null>(null);
  const [formatError, setFormatError] = useState(false);
  const r = view.request;
  const rider = view.assignedRider;
  return (
    <div className="stack">
      {rider ? <RiderLine rider={rider} /> : null}
      {r.lastUpdateAt ? (
        <p className="flush">
          <time>{t.ops.lastUpdate(formatTime(r.lastUpdateAt))}</time>
        </p>
      ) : null}
      <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.recordUpdate(r.id))}>
        {t.ops.recordUpdate}
      </button>

      {r.codeLocked ? (
        <Notice tone="attention" title={t.ops.flags.codeLocked}>
          <p>{t.ops.codeLockedNote}</p>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.ops.unlockCode(r.id))}>
            {t.ops.unlockCode}
          </button>
        </Notice>
      ) : (
        <form
          noValidate
          className="stack-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^\d{4}$/.test(code.trim())) {
              setFormatError(true);
              document.getElementById('ops-code')?.focus();
              return;
            }
            setFormatError(false);
            void run(() => api.ops.submitCode(r.id, code.trim())).then((res) => {
              if (res.ok) {
                setResult(res.value);
                setCode('');
              }
            });
          }}
        >
          <div className={`field${formatError ? ' field-invalid' : ''}`}>
            <label className="field-label" htmlFor="ops-code">
              {t.ops.codeLabel}
            </label>
            {formatError ? (
              <span className="field-error" id="ops-code-error">
                <Icon name="alert" />
                {t.rider.codeFormat}
              </span>
            ) : null}
            <input
              id="ops-code"
              className="input input-code"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={code}
              aria-invalid={formatError || undefined}
              aria-describedby={formatError ? 'ops-code-error' : undefined}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {result?.result === 'wrong' ? (
            <Notice tone="error" role="alert">
              <p>{t.rider.codeWrong(result.attemptsLeft)}</p>
            </Notice>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {t.ops.recordCode}
          </button>
        </form>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

function NoRider({ view }: { view: OpsRequestView }) {
  const { run, pending, error } = useAction();
  return (
    <div className="stack">
      <p className="flush">{t.ops.noRiderWaiting}</p>
      <ErrorLine error={error} />
      <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.retryMatching(view.request.id))}>
        {t.ops.lookAgain}
      </button>
    </div>
  );
}

function ActionPanel({ view, now }: { view: OpsRequestView; now: number }) {
  const s = view.request.status;
  const heading = useRef<HTMLHeadingElement>(null);
  useFocusWhenLost(heading, `${s}-${view.request.codeLocked}-${view.request.history.length}`);
  return (
    <section className="card stack" aria-labelledby="action-title">
      <h2 id="action-title" ref={heading} tabIndex={-1}>
        {t.ops.actionsTitle}
        <span className="sr-only">: {t.opsStatus[s]}</span>
      </h2>
      {s === 'needs_price' ? <ConfirmPrice id={view.request.id} /> : null}
      {s === 'price_sent' ? <p className="flush">{t.ops.waitingSeller}</p> : null}
      {s === 'waiting' ? <Matching view={view} /> : null}
      {s === 'offered' ? <Offered view={view} now={now} /> : null}
      {s === 'accepted' ? <Accepted view={view} /> : null}
      {s === 'picked_up' ? <PickedUp view={view} /> : null}
      {s === 'no_rider' ? <NoRider view={view} /> : null}
      {isFinal(s) ? <p className="flush">{t.ops.closedNote}</p> : null}
    </section>
  );
}

/* ---------------- Detail ---------------- */

function IncidentsSection({ view }: { view: OpsRequestView }) {
  const { run, pending } = useAction();
  const open = view.incidents.filter((i) => i.status === 'open');
  return (
    <section className="card stack-sm" aria-labelledby="ops-reports">
      <h2 id="ops-reports">{t.ops.incidentsTitle}</h2>
      <IncidentList incidents={view.incidents} />
      {open.map((i) => (
        <button key={i.id} type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.ops.reviewIncident(i.id))}>
          {t.ops.markReviewed} ({i.id})
        </button>
      ))}
      <details className="more">
        <summary>{t.ops.recordIncident}</summary>
        <IncidentForm requestId={view.request.id} by="operator" />
      </details>
    </section>
  );
}

export function RequestDetail({ id }: { id: string }) {
  const now = useNow();
  const { data: view, loading } = useApiData(() => api.ops.getRequest(id), [id]);
  if (!view) {
    return loading ? (
      <p className="spinner-line">{t.app.loading}</p>
    ) : (
      <div className="card">
        <h1>{t.app.notFoundTitle}</h1>
        <Link to="/ops">{t.ops.backToQueue}</Link>
      </div>
    );
  }
  const r = view.request;
  const nameOf = (rid: string) => firstName(view.riderNames[rid] ?? rid);

  return (
    <article className="stack" aria-labelledby="detail-title">
      <Link to="/ops" className="back-link only-narrow">
        <Icon name="chevronLeft" />
        {t.ops.backToQueue}
      </Link>
      <div className="row spread">
        <h1 id="detail-title" className="flush">
          {t.ops.detailTitle(r.id)}
        </h1>
        <StatusTag status={r.status} audience="ops" />
      </div>
      <p className="muted flush">
        <time>{t.ops.created(formatTime(r.createdAt))}</time> · <time>{t.ops.neededBy(formatTime(r.neededBy))}</time> ·{' '}
        <time>{t.ops.consent(formatTime(r.consentAt))}</time>
      </p>

      {view.overdue ? (
        <Notice tone="attention" title={t.ops.groups.overdue} role="status">
          <p>{t.ops.flags.overdue(minutesBetween(r.lastUpdateAt ?? r.statusAt, now))}</p>
        </Notice>
      ) : null}
      {view.missedPickup ? (
        <Notice tone="attention" title={t.ops.groups.missed_pickup} role="status">
          <p>{t.ops.flags.missedPickup}</p>
        </Notice>
      ) : null}

      <div className="detail-cols">
        <div className="stack">
          <ActionPanel view={view} now={now} />
          <section className="card" aria-labelledby="ops-msgs">
            <h2 id="ops-msgs">{t.ops.messagesTitle}</h2>
            <OpsMessages requestId={r.id} messages={r.messages} />
          </section>
        </div>
        <div className="stack">
          <Slip
            id={r.id}
            pickup={r.pickup}
            dropoff={r.dropoff}
            price={r.price}
            priceNote={r.payer === 'seller' ? t.payer.sellerShort : t.payer.customerShort}
            itemType={r.itemType}
            description={r.description}
            neededBy={r.neededBy}
            customerPhone={r.customerPhone}
            stub={{ kind: 'hidden' }}
          />
          <section className="card" aria-labelledby="ops-seller">
            <h2 id="ops-seller">{t.ops.seller}</h2>
            <dl className="kv">
              <dt>{t.seller.businessName}</dt>
              <dd>{r.seller.businessName}</dd>
              <dt>{t.ops.sellerWhatsapp}</dt>
              <dd className="figures">{formatPhone(r.seller.whatsapp)}</dd>
              {r.status === 'delivered' ? (
                <>
                  <dt>{t.ops.rating}</dt>
                  <dd>{t.ops.ratingValue(r.rating ? r.rating.value : null)}</dd>
                </>
              ) : null}
            </dl>
          </section>
          <IncidentsSection view={view} />
          <section className="card" aria-labelledby="ops-history">
            <h2 id="ops-history">{t.ops.historyTitle}</h2>
            <Timeline entries={r.history} nameOf={nameOf} audience="ops" />
          </section>
        </div>
      </div>
    </article>
  );
}
