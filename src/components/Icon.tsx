/** Small line icons drawn as inline SVG. Decorative: always paired with text. */
const PATHS = {
  check: 'M4 10.5l4 4 8-9',
  alert: 'M10 3l8 14H2L10 3zm0 5v4m0 2.5v.5',
  info: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM10 9v5m0-7.5v.5',
  clock: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM10 6v4.5l3 2',
  lock: 'M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9',
  chevronDown: 'M5 7.5l5 5 5-5',
  chevronLeft: 'M12.5 5l-5 5 5 5',
  chevronRight: 'M7.5 5l5 5-5 5',
  x: 'M5 5l10 10M15 5L5 15',
  message: 'M3 4h14v9H8l-4 3.5V13H3z',
  copy: 'M7 7h9v10H7zM4 13V3h9',
  route: 'M5 4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM15 12.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 7.5v3a3 3 0 0 0 3 3h5.5',
  dot: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  ring: 'M10 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  dash: 'M5 10h10',
  pause: 'M7 4v12M13 4v12',
  shield: 'M10 2.5l6 2.5v4.5c0 4-2.7 6.7-6 8-3.3-1.3-6-4-6-8V5l6-2.5zM7 10l2 2 4-4',
  plus: 'M10 4v12M4 10h12',
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.5h-3.5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const filled = name === 'dot';
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
