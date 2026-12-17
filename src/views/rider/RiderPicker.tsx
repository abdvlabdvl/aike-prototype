import { Outlet } from 'react-router';

/** Placeholder until this view is built. */
export function RiderPicker() {
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>RiderPicker</h1>
      <Outlet />
    </main>
  );
}
