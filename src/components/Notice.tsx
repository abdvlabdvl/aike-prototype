import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Tone = 'info' | 'attention' | 'error' | 'success';

const ICONS: Record<Tone, IconName> = { info: 'info', attention: 'alert', error: 'alert', success: 'check' };

/** A notice with an icon and text, so meaning never depends on colour. */
export function Notice({
  tone,
  title,
  children,
  role,
  id,
}: {
  tone: Tone;
  title?: ReactNode;
  children?: ReactNode;
  role?: 'alert' | 'status';
  id?: string;
}) {
  return (
    <div className={`notice notice-${tone}`} role={role} id={id}>
      <Icon name={ICONS[tone]} />
      <div className="notice-body">
        {title ? <strong className="notice-title">{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}
