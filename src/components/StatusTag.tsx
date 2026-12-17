import type { Status } from '../domain/types';
import { t } from '../i18n';
import { Icon, type IconName } from './Icon';

type Tone = 'attention' | 'progress' | 'done' | 'closed' | 'error';

const TONE: Record<Status, Tone> = {
  needs_price: 'attention',
  price_sent: 'attention',
  waiting: 'progress',
  offered: 'progress',
  accepted: 'progress',
  picked_up: 'progress',
  delivered: 'done',
  no_rider: 'attention',
  customer_collects: 'closed',
  declined: 'closed',
};

const ICON: Record<Tone, IconName> = {
  attention: 'alert',
  progress: 'clock',
  done: 'check',
  closed: 'dash',
  error: 'alert',
};

export function Tag({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`tag tag-${tone}`}>
      <Icon name={ICON[tone]} />
      {children}
    </span>
  );
}

/** Status in words with a shape. Internal status names are never shown. */
export function StatusTag({ status, audience }: { status: Status; audience: 'seller' | 'ops' }) {
  const label = audience === 'seller' ? t.statusShort[status] : t.opsStatus[status];
  return <Tag tone={TONE[status]}>{label}</Tag>;
}
