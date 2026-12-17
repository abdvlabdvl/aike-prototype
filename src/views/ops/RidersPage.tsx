import { CheckList } from '../../components/DeliveryParts';
import { Tag } from '../../components/StatusTag';
import { api, type RiderStatusView } from '../../data/api';
import { formatDate } from '../../domain/time';
import { formatPhone } from '../../domain/phone';
import { useApiData, useNow } from '../../hooks/useApi';
import { lgaLabel, t } from '../../i18n';

function RiderStatus({ v }: { v: RiderStatusView }) {
  if (!v.verified) return <Tag tone="error">{t.ops.riderHidden}</Tag>;
  if (v.busyReason?.code === 'on_job') return <Tag tone="progress">{t.ops.riderOnJob(v.busyReason.requestId)}</Tag>;
  if (v.busyReason) return <Tag tone="closed">{t.ops.riderBusy}</Tag>;
  return <Tag tone="done">{t.ops.riderAvailable}</Tag>;
}

export function RidersPage() {
  const now = useNow(5000);
  const { data } = useApiData(() => api.ops.listRiders(), []);
  if (!data) return <p className="spinner-line">{t.app.loading}</p>;
  return (
    <div>
      <div className="page-header">
        <h1>{t.ops.ridersTitle}</h1>
        <p>{t.ops.ridersIntro}</p>
      </div>
      <ul className="riders-grid plain-list">
        {data.map((v) => {
          const problems = v.checks.filter((c) => c.state !== 'valid');
          return (
            <li key={v.rider.id} className="card stack-sm" aria-labelledby={`rider-name-${v.rider.id}`}>
              <div className="rider-head">
                <span className={`avatar${v.verified ? '' : ' avatar-muted'}`} aria-hidden="true">
                  {v.rider.initials}
                </span>
                <div>
                  <h2 id={`rider-name-${v.rider.id}`} className="flush">
                    {v.rider.name}
                  </h2>
                  <span className="muted">
                    {t.vehicle[v.rider.vehicle]} · {t.ops.basedIn(lgaLabel(v.rider.baseLga))}
                  </span>
                </div>
              </div>
              <p className="flush">
                <RiderStatus v={v} />
              </p>
              {problems.length > 0 ? (
                <p className="check-bad flush">
                  <strong>
                    {problems
                      .map((c) =>
                        t.ops.riderHiddenReason(
                          t.checks[c.check],
                          c.state === 'expired' ? t.checkState.expired(formatDate(c.expiresAt)) : t.checkState.missing,
                        ),
                      )
                      .join('; ')}
                  </strong>
                </p>
              ) : null}
              <p className="muted flush figures">
                {t.ops.phone(formatPhone(v.rider.phone))} · {v.rider.hasSmartphone ? t.ops.hasSmartphone : t.ops.noSmartphone}
              </p>
              <CheckList checks={v.checks} now={now} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
