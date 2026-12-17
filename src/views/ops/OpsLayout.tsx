import { Outlet } from 'react-router';

/** Placeholder until this view is built. */
export function OpsLayout() {
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>OpsLayout</h1>
      <Outlet />
    </main>
  );
}
