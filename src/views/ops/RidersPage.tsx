import { Outlet } from 'react-router';

/** Placeholder until this view is built. */
export function RidersPage() {
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>RidersPage</h1>
      <Outlet />
    </main>
  );
}
