import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../data/api';
import { useApiData } from '../hooks/useApi';
import { t } from '../i18n';
import { DemoTools } from './DemoTools';
import { Icon } from './Icon';

function currentView(pathname: string): 'seller' | 'operator' | 'rider' {
  if (pathname.startsWith('/ops')) return 'operator';
  if (pathname.startsWith('/rider')) return 'rider';
  return 'seller';
}

/** The slim bar on every page: prototype notice, view switch and Demo tools. */
export function TopBar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const view = currentView(pathname);
  const { data: settings } = useApiData(() => api.demo.getSettings(), []);

  const links = [
    { to: '/', key: 'seller', label: t.app.views.seller },
    { to: '/ops', key: 'operator', label: t.app.views.operator },
    { to: '/rider', key: 'rider', label: t.app.views.rider },
  ] as const;

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        {t.app.skipToContent}
      </a>
      <aside className="proto-notice" aria-label={t.app.prototypeLabel}>
        <strong>{t.app.prototypeNoticeLead}</strong> {t.app.prototypeNotice}
      </aside>
      <nav className="viewbar" aria-label={t.app.viewSwitch}>
        <div className="viewbar-inner">
          <ul className="view-switch">
            {links.map((l) => (
              <li key={l.key}>
                <Link to={l.to} aria-current={view === l.key ? 'page' : undefined}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="demo-toggle"
            aria-expanded={open}
            aria-controls="demo-panel"
            onClick={() => setOpen((o) => !o)}
          >
            {t.demo.toggle}
            <Icon name="chevronDown" />
          </button>
        </div>
      </nav>
      <div id="demo-panel" hidden={!open}>
        {open ? <DemoTools /> : null}
      </div>
      {settings?.offline ? (
        <p className="banner banner-offline" role="status">
          <Icon name="alert" />
          {t.app.offline}
        </p>
      ) : null}
      {settings?.storageMode === 'memory' ? (
        <p className="banner banner-info" role="status">
          <Icon name="info" />
          {t.app.storageBlocked}
        </p>
      ) : null}
    </>
  );
}
