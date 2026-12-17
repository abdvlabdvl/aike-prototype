/** Nigerian mobile prefixes accepted by the prototype. */
const PREFIXES = ['70', '80', '81', '90', '91'] as const;

const LOCAL = new RegExp(`^0(${PREFIXES.join('|')})\\d{8}$`);
const INTERNATIONAL = new RegExp(`^\\+234(${PREFIXES.join('|')})\\d{8}$`);

/**
 * Returns the number in 11-digit local form (e.g. 08000000001), or null if it
 * is not a Nigerian mobile number. Spaces and dashes are ignored.
 */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s-]/g, '');
  if (LOCAL.test(compact)) return compact;
  if (INTERNATIONAL.test(compact)) return `0${compact.slice(4)}`;
  return null;
}

export function isValidPhone(raw: string): boolean {
  return normalizePhone(raw) !== null;
}

/** 08000000001 -> "0800 000 0001" for display. */
export function formatPhone(local: string): string {
  const n = normalizePhone(local) ?? local;
  if (n.length !== 11) return n;
  return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
}
