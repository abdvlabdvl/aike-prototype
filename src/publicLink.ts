/**
 * The link to share. Comes only from VITE_PUBLIC_URL in .env.production;
 * if that is empty, the address the page is open on.
 */
export function publicLink(): string {
  const configured = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.trim();
  if (configured) return configured;
  return `${window.location.origin}${window.location.pathname}`;
}
