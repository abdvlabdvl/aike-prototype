import { Link, Outlet, useLocation } from 'react-router';
import { t } from '../../i18n';

export function OpsLayout() {
  const { pathname } = useLocation();
  const onRiders = pathname.startsWith('/ops/riders');
  return (
    <main id="main" tabIndex={-1} className="page page-wide">
      <nav aria-label={t.app.views.operator}>
        <ul className="subnav subnav-narrow">
          <li>
            <Link to="/ops" aria-current={!onRiders ? 'page' : undefined}>
              {t.ops.nav.queue}
            </Link>
          </li>
          <li>
            <Link to="/ops/riders" aria-current={onRiders ? 'page' : undefined}>
              {t.ops.nav.riders}
            </Link>
          </li>
        </ul>
      </nav>
      <Outlet />
    </main>
  );
}
