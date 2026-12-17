import { Outlet } from 'react-router';

/** Placeholder until this view is built. */
export function RiderJobs() {
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>RiderJobs</h1>
      <Outlet />
    </main>
  );
}
