import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { IncidentForm, IncidentList, RatingForm, RiderProfileCard, SellerMessages, Timeline, WhatsAppLink, firstName } from '../../components/DeliveryParts';
import { Icon } from '../../components/Icon';
import { Notice } from '../../components/Notice';
import { Slip, type SlipStub } from '../../components/Slip';
import { StatusTag, Tag } from '../../components/StatusTag';
import { api } from '../../data/api';
import { formatNaira } from '../../domain/format';
import { buildCustomerShare } from '../../domain/messages';
import type { SellerRequestView } from '../../domain/privacy';
import { isFinal } from '../../domain/status';
import { expectedPickupWindow, formatTime, formatWindow, nextSlotAfter } from '../../domain/time';
import { useAction, useApiData, useFocusWhenLost, useNow } from '../../hooks/useApi';
import { t } from '../../i18n';

function stubFor(view: SellerRequestView): SlipStub {
  if (view.customerCode) return { kind: 'code', code: view.customerCode };
  return { kind: 'later' };
}

function StatusPanel({ view, now }: { view: SellerRequestView; now: number }) {
  const { run, pending, error } = useAction();
  const [confirmDecline, setConfirmDecline] = useState(false);
  const s = view.status;
  const heading = useRef<HTMLHeadingElement>(null);
  useFocusWhenLost(heading, `${s}-${view.rating ? 'rated' : ''}`);

  return (
    <section className="card stack" aria-labelledby="status-heading">
      <div>
        <p className="slip-label">{t.seller.whatNext}</p>
        <h2 id="status-heading" ref={heading} tabIndex={-1}>
          {t.sellerStatus[s]}
        </h2>
        <p>{t.sellerNext[s]}</p>
      </div>

      {(s === 'waiting' || s === 'offered') && view.reassigned ? (
        <Notice tone="attention">
          <p>{t.seller.reassigningNote}</p>
        </Notice>
      ) : null}

      {s === 'waiting' || s === 'offered' ? (
        <p className="row">
          <Icon name="clock" />
          <span>
            <time>{t.seller.expectedPickup(formatWindow(expectedPickupWindow(view.statusAt, now)))}</time>
          </span>
          <Tag tone="attention">{t.seller.notConfirmed}</Tag>
        </p>
      ) : null}

      {s === 'price_sent' && view.price !== null ? (
        <>
          <p className="price-panel">
            <span className="slip-label">{t.slip.fee}</span>
            <span className="price">{formatNaira(view.price)}</span>
          </p>
          {confirmDecline ? (
            <div className="stack-sm">
              <p>{t.seller.declineConfirm}</p>
              <div className="btn-row">
                <button type="button" className="btn btn-danger" disabled={pending} onClick={() => void run(() => api.seller.respondToPrice(view.id, false))}>
                  {t.seller.declinePrice}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirmDecline(false)}>
                  {t.common.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="btn-row">
              <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.seller.respondToPrice(view.id, true))}>
                {t.seller.acceptPrice(formatNaira(view.price))}
              </button>
              <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setConfirmDecline(true)}>
                {t.seller.declinePrice}
              </button>
            </div>
          )}
        </>
      ) : null}

      {(s === 'accepted' || s === 'picked_up') && view.pickupWindow ? (
        <>
          {view.reassigned && s === 'accepted' ? (
            <Notice tone="info">
              <p>{t.seller.reassignedNote}</p>
            </Notice>
          ) : null}
          {s === 'accepted' ? (
            <p className="row">
              <Icon name="clock" />
              <span>
                <strong>{t.seller.pickupWindow}: </strong>
                <time>{t.seller.pickupWindowConfirmed(formatWindow(view.pickupWindow))}</time>
              </span>
            </p>
          ) : null}
        </>
      ) : null}

      {s === 'picked_up' && view.codeLocked ? (
        <Notice tone="attention">
          <p>{t.seller.codeLocked}</p>
        </Notice>
      ) : null}

      {s === 'delivered' && view.deliveredAt ? (
        <p className="row">
          <Icon name="check" />
          <time>{t.seller.deliveredAt(formatTime(view.deliveredAt))}</time>
        </p>
      ) : null}

      {s === 'no_rider' ? <NoRiderChoices view={view} now={now} /> : null}

      {s === 'customer_collects' ? <p>{t.seller.closedReasonCollects}</p> : null}
      {s === 'declined' ? <p>{t.seller.closedReasonDeclined}</p> : null}

      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
    </section>
  );
}

function NoRiderChoices({ view, now }: { view: SellerRequestView; now: number }) {
  const { run, pending, error } = useAction();
  const next = nextSlotAfter(view.neededBy, now);
  return (
    <div className="stack-sm">
      {next === null ? <p className="muted">{t.seller.noRiderNoSlot}</p> : null}
      <div className="btn-row">
        {next !== null ? (
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run(() => api.seller.chooseAfterNoRider(view.id, 'next_slot'))}>
            {t.seller.noRiderNextSlot(formatTime(next))}
          </button>
        ) : null}
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.seller.chooseAfterNoRider(view.id, 'customer_collects'))}>
          {t.seller.noRiderCollects}
        </button>
      </div>
      {error ? (
        <Notice tone="error" role="alert">
          <p>{error}</p>
        </Notice>
      ) : null}
    </div>
  );
}

export function OrderPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const justSent = (location.state as { justSent?: boolean } | null)?.justSent === true;
  const now = useNow();
  const { data: view, loading } = useApiData(() => api.seller.getRequest(id), [id]);
  const { data: incidents } = useApiData(() => api.listIncidents(id), [id]);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (justSent) headingRef.current?.focus();
  }, [justSent, view?.id]);

  if (!view) {
    if (loading) return <p className="spinner-line">{t.app.loading}</p>;
    return (
      <>
        <h1>{t.app.notFoundTitle}</h1>
        <p>
          <Link to="/deliveries">{t.seller.deliveriesTitle}</Link>
        </p>
      </>
    );
  }

  const canReport = view.status === 'accepted' || view.status === 'picked_up' || view.status === 'delivered';
  const nameOf = (rid: string) => (view.rider && view.rider.id === rid ? firstName(view.rider.name) : t.seller.aRider);

  return (
    <div className="stack" key={view.id}>
      {justSent && (view.status === 'waiting' || view.status === 'needs_price') ? (
        <Notice tone="success" title={t.seller.sentTitle} role="status">
          <p>{t.seller.sentBody(view.id)}</p>
        </Notice>
      ) : null}

      <div className="row spread">
        <h1 ref={headingRef} tabIndex={-1} className="flush">
          {t.seller.orderTitle(view.id)}
        </h1>
        <StatusTag status={view.status} audience="seller" />
      </div>

      <StatusPanel view={view} now={now} />

      <Slip
        id={view.id}
        pickup={view.pickup}
        dropoff={view.dropoff}
        price={view.price}
        priceNote={view.price !== null ? (view.payer === 'seller' ? t.payer.sellerShort : t.payer.customerShort) : t.seller.priceOperator}
        itemType={view.itemType}
        description={view.description}
        neededBy={view.neededBy}
        customerPhone={view.customerPhone}
        stub={stubFor(view)}
      />
      {view.customerCode ? <p className="muted">{t.seller.codeHint}</p> : null}

      {view.rider ? <RiderProfileCard rider={view.rider} title={t.seller.riderTitle} /> : null}

      {view.status === 'delivered' ? (
        <section className="card" aria-label={t.rating.title}>
          <RatingForm requestId={view.id} rating={view.rating} />
        </section>
      ) : null}

      {!isFinal(view.status) ? (
        <section className="card stack-sm" aria-labelledby="share-title">
          <h2 id="share-title">{t.seller.shareTitle}</h2>
          <pre className="msg-text">{buildCustomerShare(view)}</pre>
          <WhatsAppLink text={buildCustomerShare(view)} label={view.customerCode ? t.seller.shareButton : t.seller.shareStatusButton} />
          <p className="muted small">{t.seller.shareNote}</p>
        </section>
      ) : null}

      {canReport ? (
        <section className="card" aria-labelledby="report-title">
          <details className="more">
            <summary>
              <span id="report-title">{t.seller.reportProblem}</span>
            </summary>
            <IncidentForm requestId={view.id} by="seller" />
          </details>
        </section>
      ) : null}

      {incidents && incidents.length > 0 ? (
        <section aria-labelledby="reports-title">
          <h2 id="reports-title">{t.incident.reportsTitle}</h2>
          <IncidentList incidents={incidents} />
        </section>
      ) : null}

      <section aria-labelledby="messages-title">
        <h2 id="messages-title">{t.seller.messagesTitle}</h2>
        <SellerMessages messages={view.messages} />
      </section>

      <section className="card" aria-labelledby="timeline-title">
        <h2 id="timeline-title">{t.seller.historyTitle}</h2>
        <Timeline entries={view.history} nameOf={nameOf} audience="seller" />
        <p className="muted small">{t.seller.consentRecorded(formatTime(view.consentAt))}</p>
      </section>
    </div>
  );
}
