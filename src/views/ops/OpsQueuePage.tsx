import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { firstName } from '../../components/DeliveryParts';
import { Icon } from '../../components/Icon';
import { Notice } from '../../components/Notice';
import { StatusTag, Tag } from '../../components/StatusTag';
import { api, type QueueView } from '../../data/api';
import { formatNaira } from '../../domain/format';
import { ACTION_GROUPS, type QueueEntry } from '../../domain/queue';
import { MINUTE, formatTime, minutesBetween } from '../../domain/time';
import { useAction, useApiData, useNow } from '../../hooks/useApi';
import { lgaLabel, t } from '../../i18n';
import { RequestDetail } from './RequestDetail';

function EntryFlag({ entry, view, now }: { entry: QueueEntry; view: QueueView; now: number }) {
  const r = entry.request;
  switch (entry.group) {
    case 'price':
      return <Tag tone="attention">{t.ops.flags.price}</Tag>;
    case 'rider': {
      if (r.status === 'offered' && r.offer) {
        const name = view.riders.find((x) => x.id === r.offer?.riderId)?.name ?? '';
        const left = Math.ceil((r.offer.expiresAt - now) / MINUTE);
        return <Tag tone="progress">{t.ops.flags.offered(firstName(name), t.common.minutesLeft(left))}</Tag>;
      }
      const last = r.history[r.history.length - 1];
      return <Tag tone="attention">{last?.type === 'reassigned' ? t.ops.flags.riderLeft : t.ops.flags.waiting}</Tag>;
    }
    case 'missed_pickup':
      return <Tag tone="attention">{t.ops.flags.missedPickup}</Tag>;
    case 'overdue':
      return <Tag tone="attention">{t.ops.flags.overdue(minutesBetween(r.lastUpdateAt ?? r.statusAt, now))}</Tag>;
    case 'code_locked':
      return <Tag tone="attention">{t.ops.flags.codeLocked}</Tag>;
    case 'incident': {
      const inc = view.openIncidents.find((i) => i.requestId === r.id);
      return <Tag tone="attention">{t.ops.flags.incident(inc ? t.incident.types[inc.type] : '')}</Tag>;
    }
    default:
      return <StatusTag status={r.status} audience="ops" />;
  }
}

function PausedBanner({ view }: { view: QueueView }) {
  const [reviewed, setReviewed] = useState(false);
  const [tried, setTried] = useState(false);
  const { run, pending, error } = useAction();
  if (!view.intake.paused) return null;
  const inc = view.pausingIncident;
  return (
    <Notice tone="attention" title={t.ops.pausedTitle} role="status">
      <p>{t.ops.pausedBody(inc?.requestId ?? '', formatTime(view.intake.pausedAt ?? 0))}</p>
      {inc ? (
        <p>
          <Link to={`/ops/request/${inc.requestId}`}>{t.ops.detailTitle(inc.requestId)}</Link>
          {`: ${inc.details}`}
        </p>
      ) : null}
      <label className="choice" htmlFor="resume-reviewed">
        <input id="resume-reviewed" type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
        <span>{t.ops.reviewedCheck}</span>
      </label>
      {tried && !reviewed ? (
        <p className="field-error" role="alert">
          <Icon name="alert" />
          {t.ops.resumeNeedsReview}
        </p>
      ) : null}
      {error ? <p className="field-error">{error}</p> : null}
      <p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() => {
            setTried(true);
            if (!reviewed) {
              document.getElementById('resume-reviewed')?.focus();
              return;
            }
            void run(() => api.ops.resumeIntake(true));
          }}
        >
          {t.ops.resume}
        </button>
      </p>
    </Notice>
  );
}

function QueueList({ activeId }: { activeId?: string }) {
  const now = useNow();
  const { data: view } = useApiData(() => api.ops.getQueue(), []);
  if (!view) return <p className="spinner-line">{t.app.loading}</p>;
  const actionCount = view.groups.filter((g) => ACTION_GROUPS.includes(g.group)).reduce((n, g) => n + g.entries.length, 0);

  return (
    <div>
      <div className="page-header">
        <h1>{t.ops.queueTitle}</h1>
        <p>
          {t.ops.queueIntro} <span className="figures">{t.ops.actionCount(actionCount)}</span>
        </p>
      </div>
      <PausedBanner view={view} />
      {view.groups.map(({ group, entries }) => {
        const isAction = ACTION_GROUPS.includes(group);
        if (!isAction && entries.length === 0) return null;
        const headingId = `group-${group}`;
        return (
          <section key={group} className="queue-group" aria-labelledby={headingId}>
            <h2 id={headingId}>
              {t.ops.groups[group]}
              <span className={`count${entries.length === 0 ? ' count-zero' : ''}`}>
                <span className="sr-only">: </span>
                {entries.length}
              </span>
            </h2>
            {entries.length === 0 ? (
              <p className="group-empty">{t.ops.groupEmpty}</p>
            ) : (
              <ul className="req-list">
                {entries.map((e) => (
                  <li key={e.request.id}>
                    <Link
                      className="req-link"
                      to={`/ops/request/${e.request.id}`}
                      aria-current={activeId === e.request.id ? 'page' : undefined}
                    >
                      <span className="req-route">
                        {t.common.route(lgaLabel(e.request.pickup.lga), lgaLabel(e.request.dropoff.lga))}
                      </span>
                      <span className="req-id">{e.request.id}</span>
                      <span className="req-meta">
                        <time>{t.common.by(formatTime(e.request.neededBy))}</time>
                        {' · '}
                        <span className="figures">
                          {e.request.price !== null ? formatNaira(e.request.price) : t.slip.priceTbc}
                        </span>
                      </span>
                      <span className="req-flag row">
                        <EntryFlag entry={e} view={view} now={now} />
                        {e.unsentMessages > 0 ? (
                          <Tag tone="progress">{t.ops.flags.messages(e.unsentMessages)}</Tag>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function OpsQueuePage() {
  const { id } = useParams();
  return (
    <div className="ops-split" data-detail={id ? 'true' : 'false'}>
      <section className="queue-col" aria-label={t.ops.queueTitle}>
        <QueueList activeId={id} />
      </section>
      <section className="detail-col">
        {id ? (
          <RequestDetail key={id} id={id} />
        ) : (
          <div className="card empty-detail">
            <p className="muted flush">{t.ops.selectRequest}</p>
          </div>
        )}
      </section>
    </div>
  );
}
