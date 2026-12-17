import { Link, Outlet, useLocation } from 'react-router';
import { t } from '../../i18n';
import { DraftProvider } from './draft';

export function SellerLayout() {
  const { pathname } = useLocation();
  const inRequest = pathname === '/' || pathname.startsWith('/request');
  return (
    <DraftProvider>
      <main id="main" tabIndex={-1} className="page">
        <nav aria-label={t.app.views.seller}>
          <ul className="subnav">
            <li>
              <Link to="/" aria-current={inRequest ? 'page' : undefined}>
                {t.seller.nav.newRequest}
              </Link>
            </li>
            <li>
              <Link to="/deliveries" aria-current={pathname.startsWith('/deliveries') || pathname.startsWith('/order') ? 'page' : undefined}>
                {t.seller.nav.deliveries}
              </Link>
            </li>
          </ul>
        </nav>
        <Outlet />
      </main>
    </DraftProvider>
  );
}
