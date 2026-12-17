import { HashRouter, Route, Routes } from 'react-router';
import { t } from './i18n';

export function App() {
  return (
    <HashRouter>
      <p className="notice"><strong>{t.app.prototypeNoticeLead}</strong> {t.app.prototypeNotice}</p>
      <Routes>
        <Route path="*" element={<main><h1>{t.app.name}</h1><p>{t.seller.intro}</p></main>} />
      </Routes>
    </HashRouter>
  );
}
