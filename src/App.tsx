import { Component, type ReactNode } from 'react';
import { HashRouter, Link, Route, Routes } from 'react-router';
import { TopBar } from './components/TopBar';
import { api } from './data/api';
import { t } from './i18n';
import { MyDeliveries } from './views/seller/MyDeliveries';
import { OrderPage } from './views/seller/OrderPage';
import { ItemStep, ReviewStep, RouteStep } from './views/seller/RequestSteps';
import { SellerLayout } from './views/seller/SellerLayout';
import { OpsLayout } from './views/ops/OpsLayout';
import { OpsQueuePage } from './views/ops/OpsQueuePage';
import { RidersPage } from './views/ops/RidersPage';
import { RiderJobs } from './views/rider/RiderJobs';
import { RiderPicker } from './views/rider/RiderPicker';

function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>{t.app.notFoundTitle}</h1>
      <p>{t.app.notFoundBody}</p>
      <Link to="/">{t.app.notFoundLink}</Link>
    </main>
  );
}

/** Last line of defence: show a way out instead of a blank page. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main id="main" className="page">
        <h1>{t.app.crashTitle}</h1>
        <p>{t.app.crashBody}</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            void api.demo.reset().then(() => {
              window.location.hash = '#/';
              window.location.reload();
            });
          }}
        >
          {t.demo.reset}
        </button>
      </main>
    );
  }
}

export function App() {
  return (
    <HashRouter>
      <ErrorBoundary>
        <TopBar />
        <Routes>
          <Route element={<SellerLayout />}>
            <Route index element={<RouteStep />} />
            <Route path="request/item" element={<ItemStep />} />
            <Route path="request/review" element={<ReviewStep />} />
            <Route path="order/:id" element={<OrderPage />} />
            <Route path="deliveries" element={<MyDeliveries />} />
          </Route>
          <Route path="ops" element={<OpsLayout />}>
            <Route index element={<OpsQueuePage />} />
            <Route path="request/:id" element={<OpsQueuePage />} />
            <Route path="riders" element={<RidersPage />} />
          </Route>
          <Route path="rider" element={<RiderPicker />} />
          <Route path="rider/:riderId" element={<RiderJobs />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ErrorBoundary>
    </HashRouter>
  );
}
