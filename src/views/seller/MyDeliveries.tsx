import { Link } from 'react-router';
import { StatusTag } from '../../components/StatusTag';
import { api } from '../../data/api';
import { formatNaira } from '../../domain/format';
import type { SellerRequestView } from '../../domain/privacy';
import { isFinal } from '../../domain/status';
import { formatTime } from '../../domain/time';
import { useApiData } from '../../hooks/useApi';
import { lgaLabel, t } from '../../i18n';

function Row({ r }: { r: SellerRequestView }) {
  return (
    <li>
      <Link className="req-link" to={`/order/${r.id}`}>
        <span className="req-route">{t.common.route(lgaLabel(r.pickup.lga), lgaLabel(r.dropoff.lga))}</span>
        <span className="req-id">{r.id}</span>
        <span className="req-meta">
          <time>{t.common.by(formatTime(r.neededBy))}</time>
          {' · '}
          <span className="figures">{r.price !== null ? formatNaira(r.price) : t.slip.priceTbc}</span>
        </span>
        <span className="req-flag">
          <StatusTag status={r.status} audience="seller" />
        </span>
      </Link>
    </li>
  );
}

export function MyDeliveries() {
  const { data, loading } = useApiData(() => api.seller.listRequests(), []);
  if (!data) return <p className="spinner-line">{loading ? t.app.loading : t.seller.noDeliveries}</p>;
  const current = data.filter((r) => !isFinal(r.status));
  const past = data.filter((r) => isFinal(r.status));
  return (
    <div>
      <h1>{t.seller.deliveriesTitle}</h1>
      <h2 className="section-title">{t.seller.current}</h2>
      {current.length ? (
        <ul className="req-list">
          {current.map((r) => (
            <Row key={r.id} r={r} />
          ))}
        </ul>
      ) : (
        <p className="muted">{t.seller.noDeliveries}</p>
      )}
      <h2 className="section-title">{t.seller.past}</h2>
      {past.length ? (
        <ul className="req-list">
          {past.map((r) => (
            <Row key={r.id} r={r} />
          ))}
        </ul>
      ) : (
        <p className="muted">{t.seller.noDeliveries}</p>
      )}
      <p className="section-title">
        <Link to="/" className="btn btn-primary btn-block">
          {t.seller.newRequestLink}
        </Link>
      </p>
    </div>
  );
}
