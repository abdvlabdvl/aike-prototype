import { Link } from 'react-router';
import { Tag } from '../../components/StatusTag';
import { api } from '../../data/api';
import { useApiData } from '../../hooks/useApi';
import { lgaLabel, t } from '../../i18n';

export function RiderPicker() {
  const { data } = useApiData(() => api.rider.listRiders(), []);
  return (
    <main id="main" tabIndex={-1} className="page">
      <div className="page-header">
        <h1>{t.rider.pickTitle}</h1>
        <p>{t.rider.pickIntro}</p>
      </div>
      {!data ? (
        <p className="spinner-line">{t.app.loading}</p>
      ) : (
        <ul className="req-list">
          {data.map((v) => (
            <li key={v.rider.id}>
              <Link className="req-link rider-pick" to={`/rider/${v.rider.id}`}>
                <span className="rider-head">
                  <span className={`avatar${v.verified ? '' : ' avatar-muted'}`} aria-hidden="true">
                    {v.rider.initials}
                  </span>
                  <span>
                    <span className="req-route">{v.rider.name}</span>
                    <br />
                    <span className="muted">
                      {t.vehicle[v.rider.vehicle]} · {lgaLabel(v.rider.baseLga)}
                    </span>
                  </span>
                </span>
                <span className="req-flag row">
                  {v.verified ? null : <Tag tone="error">{t.rider.hidden}</Tag>}
                  <span className="muted">{v.rider.hasSmartphone ? t.ops.hasSmartphone : t.ops.noSmartphone}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
