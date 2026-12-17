import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Icon } from '../../components/Icon';
import { Notice } from '../../components/Notice';
import { Slip } from '../../components/Slip';
import { api } from '../../data/api';
import type { CodeResult } from '../../domain/codes';
import { formatNaira } from '../../domain/format';
import { buildOfferSms } from '../../domain/messages';
import { formatPhone } from '../../domain/phone';
import type { RiderJobView, RiderOfferView } from '../../domain/privacy';
import { MINUTE, formatDate, formatTime, formatWindow } from '../../domain/time';
import { useAction, useApiData, useFocusWhenLost, useNow } from '../../hooks/useApi';
import { itemLabel, lgaLabel, t } from '../../i18n';

/* Everything on this page comes from api.rider.getJobs, which only returns the
 * privacy-safe views: before accepting there is no customer phone, exact
 * address or description to show, and there is never a customer code. */

function Offer({ offer, riderId, now }: { offer: RiderOfferView; riderId: string; now: number }) {
  const { run, pending, error } = useAction();
  const left = Math.ceil((offer.expiresAt - now) / MINUTE);
  return (
    <section className="stack" aria-labelledby={`offer-${offer.requestId}`}>
      <h2 id={`offer-${offer.requestId}`}>{t.rider.offerTitle}</h2>
      <p className="row flush">
        <Icon name="clock" />
        <strong>
          <time>{t.rider.answerBy(formatTime(offer.expiresAt), t.common.minutesLeft(left))}</time>
        </strong>
      </p>
      <Slip
        id={offer.requestId}
        redactedCaption
        pickup={{ ...offer.pickup, landmark: null }}
        dropoff={{ ...offer.dropoff, landmark: null }}
        price={offer.fee}
        priceNote={t.rider.payCash(offer.payer === 'seller' ? t.payer.sellerShort : t.payer.customerShort)}
        itemType={offer.itemType}
        description={null}
        neededBy={offer.neededBy}
        customerPhone={null}
        stub={{ kind: 'rider' }}
      />
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
      <div className="btn-row">
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.rider.accept(offer.requestId, riderId))}>
          <Icon name="check" />
          {t.rider.accept}
        </button>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.rider.decline(offer.requestId, riderId))}>
          {t.rider.decline}
        </button>
      </div>
      <div className="stack-sm">
        <h3>{t.rider.smsTitle}</h3>
        <p className="muted flush">{t.rider.smsNote}</p>
        <pre className="sms">{buildOfferSms(offer)}</pre>
      </div>
    </section>
  );
}

function CodeEntry({ job, riderId, onDelivered }: { job: RiderJobView; riderId: string; onDelivered: () => void }) {
  const { run, pending, error } = useAction();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<CodeResult | null>(null);
  const [formatError, setFormatError] = useState(false);
  const id = `code-${job.requestId}`;

  if (job.codeLocked) {
    return (
      <Notice tone="attention" title={t.rider.codeTitle} role="alert">
        <p>{t.rider.codeLocked}</p>
      </Notice>
    );
  }

  return (
    <form
      noValidate
      className="card stack-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^\d{4}$/.test(code)) {
          setFormatError(true);
          document.getElementById(id)?.focus();
          return;
        }
        setFormatError(false);
        void run(() => api.rider.submitCode(job.requestId, riderId, code)).then((res) => {
          if (!res.ok) return;
          setResult(res.value);
          setCode('');
          if (res.value.result === 'correct') onDelivered();
          else document.getElementById(id)?.focus();
        });
      }}
    >
      <h3>{t.rider.codeTitle}</h3>
      <div className={`field${formatError || result?.result === 'wrong' ? ' field-invalid' : ''}`}>
        <label className="field-label" htmlFor={id}>
          {t.rider.codeLabel}
        </label>
        <span className="field-hint" id={`${id}-hint`}>
          {t.rider.codeHint}
        </span>
        {formatError ? (
          <span className="field-error" id={`${id}-error`}>
            <Icon name="alert" />
            {t.rider.codeFormat}
          </span>
        ) : null}
        {result?.result === 'wrong' && !formatError ? (
          <span className="field-error" id={`${id}-error`} role="alert">
            <Icon name="alert" />
            {t.rider.codeWrong(result.attemptsLeft)}
          </span>
        ) : null}
        <input
          id={id}
          className="input input-code"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={code}
          aria-invalid={formatError || result?.result === 'wrong' || undefined}
          aria-describedby={`${id}-hint${formatError || result?.result === 'wrong' ? ` ${id}-error` : ''}`}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
        {t.rider.confirmDelivery}
      </button>
    </form>
  );
}

function ActiveJob({ job, riderId, onDelivered }: { job: RiderJobView; riderId: string; onDelivered: () => void }) {
  const { run, pending, error } = useAction();
  const [confirmCancel, setConfirmCancel] = useState(false);
  return (
    <section className="stack" aria-labelledby={`job-${job.requestId}`}>
      <h2 id={`job-${job.requestId}`}>{t.rider.accepted}</h2>
      {job.status === 'accepted' && job.pickupWindow ? (
        <p className="row flush">
          <Icon name="clock" />
          <strong>
            <time>{t.rider.pickupBy(formatWindow(job.pickupWindow))}</time>
          </strong>
        </p>
      ) : null}
      <Slip
        id={job.requestId}
        pickup={job.pickup}
        dropoff={job.dropoff}
        price={job.fee}
        priceNote={t.rider.payCash(job.payer === 'seller' ? t.payer.sellerShort : t.payer.customerShort)}
        itemType={job.itemType}
        description={job.description}
        neededBy={job.neededBy}
        customerPhone={job.customerPhone}
        stub={job.codeLocked ? { kind: 'locked' } : { kind: 'rider' }}
      />
      <dl className="kv card">
        <dt>{t.ops.seller}</dt>
        <dd>{job.seller.businessName}</dd>
        <dt>{t.ops.sellerWhatsapp}</dt>
        <dd className="figures">{formatPhone(job.seller.whatsapp)}</dd>
      </dl>
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
      {job.status === 'accepted' ? (
        <>
          <button type="button" className="btn btn-primary btn-block" disabled={pending} onClick={() => void run(() => api.rider.markPickedUp(job.requestId, riderId))}>
            {t.rider.markPickedUp}
          </button>
          {confirmCancel ? (
            <div className="stack-sm">
              <p className="flush">{t.rider.cantDoConfirm}</p>
              <div className="btn-row">
                <button type="button" className="btn btn-danger" disabled={pending} onClick={() => void run(() => api.rider.cancel(job.requestId, riderId))}>
                  {t.rider.cantDo}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirmCancel(false)}>
                  {t.common.cancel}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={() => setConfirmCancel(true)}>
              {t.rider.cantDo}
            </button>
          )}
        </>
      ) : (
        <CodeEntry job={job} riderId={riderId} onDelivered={onDelivered} />
      )}
    </section>
  );
}

export function RiderJobs() {
  const { riderId = '' } = useParams();
  const now = useNow();
  const { data, loading } = useApiData(() => api.rider.getJobs(riderId), [riderId]);
  const [delivered, setDelivered] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const jobKey = data ? `${data.offers.map((o) => o.requestId).join()}|${data.active.map((a) => `${a.requestId}:${a.status}:${a.codeLocked}`).join()}|${delivered}` : '';
  useFocusWhenLost(heading, jobKey);

  if (!data) {
    return (
      <main id="main" tabIndex={-1} className="page">
        {loading ? <p className="spinner-line">{t.app.loading}</p> : <h1>{t.app.notFoundTitle}</h1>}
        <Link to="/rider">{t.rider.changeRider}</Link>
      </main>
    );
  }

  const problem = data.checks.find((c) => c.state !== 'valid');

  return (
    <main id="main" tabIndex={-1} className="page stack">
      <div className="row spread">
        <div className="rider-head">
          <span className={`avatar${data.verified ? '' : ' avatar-muted'}`} aria-hidden="true">
            {data.rider.initials}
          </span>
          <div>
            <h1 className="flush" ref={heading} tabIndex={-1}>
              {data.rider.name}
            </h1>
            <span className="muted">{t.vehicle[data.rider.vehicle]}</span>
          </div>
        </div>
        <Link to="/rider" className="back-link">
          {t.rider.changeRider}
        </Link>
      </div>

      {problem ? (
        <Notice tone="error" title={t.rider.hiddenTitle} role="status">
          <p>
            {problem.state === 'expired'
              ? t.rider.hiddenBody(t.checks[problem.check], formatDate(problem.expiresAt))
              : t.rider.hiddenMissing(t.checks[problem.check])}
          </p>
        </Notice>
      ) : null}

      {delivered ? (
        <Notice tone="success" role="status">
          <p>{t.rider.delivered}</p>
        </Notice>
      ) : null}

      {data.offers.map((o) => (
        <Offer key={o.requestId} offer={o} riderId={riderId} now={now} />
      ))}
      {data.active.map((j) => (
        <ActiveJob key={j.requestId} job={j} riderId={riderId} onDelivered={() => setDelivered(true)} />
      ))}

      {data.offers.length === 0 && data.active.length === 0 && !problem ? (
        <Notice tone="info" role="status">
          <p>{t.rider.noJob}</p>
        </Notice>
      ) : null}

      {data.past.length > 0 ? (
        <section aria-labelledby="past-title">
          <h2 id="past-title">{t.rider.pastTitle}</h2>
          <ul className="req-list">
            {data.past.map((p) => (
              <li key={`${p.requestId}-${p.at}`} className="req-link">
                <span className="req-route">{t.common.route(lgaLabel(p.pickup.lga), lgaLabel(p.dropoff.lga))}</span>
                <span className="req-id">{p.requestId}</span>
                <span className="req-meta">
                  {itemLabel(p.itemType)}
                  {p.fee !== null ? <span className="figures">{` · ${formatNaira(p.fee)}`}</span> : null}
                  {' · '}
                  <time>{formatTime(p.at)}</time>
                </span>
                <span className="req-flag muted">{t.rider.pastOutcome[p.outcome]}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
