import type { ReactNode } from 'react';
import type { LgaId } from '../config/pilot';
import { formatNaira } from '../domain/format';
import { formatPhone } from '../domain/phone';
import { formatTime } from '../domain/time';
import type { ItemChoice, Payer } from '../domain/types';
import { itemLabel, lgaLabel, t } from '../i18n';
import { Icon } from './Icon';

/**
 * The delivery slip, used in all three views.
 * A value of `null` means "hidden from this viewer": it is drawn as a
 * blanked-out line. `undefined` means "not part of this slip".
 * The slip never decides what to hide: it only draws what the data module
 * returned, so hidden values are simply not there.
 */
export interface SlipPlace {
  lga: LgaId | '';
  area: string;
  landmark?: string | null;
}

export type SlipStub =
  | { kind: 'code'; code: string }
  | { kind: 'later' }
  | { kind: 'rider' }
  | { kind: 'hidden' }
  | { kind: 'locked' };

export interface SlipProps {
  id: string;
  pickup: SlipPlace;
  dropoff: SlipPlace;
  price: number | null;
  priceNote?: ReactNode;
  itemType?: ItemChoice | '';
  description?: string | null;
  neededBy?: number | null;
  payer?: Payer | '' | null;
  customerPhone?: string | null;
  stub?: SlipStub;
  status?: ReactNode;
  compact?: boolean;
  /** Show the "blanked lines are hidden until you accept" caption. */
  redactedCaption?: boolean;
  label?: string;
}

function Redacted({ short }: { short?: boolean }) {
  return <span className={`redacted${short ? ' short' : ''}`} role="img" aria-label={t.slip.redacted} />;
}

function Stop({ label, place }: { label: string; place: SlipPlace }) {
  return (
    <li className="slip-stop">
      <span className="slip-label">{label}</span>
      <span className="slip-place">
        {place.lga ? lgaLabel(place.lga) : '—'}
        {place.area ? <span className="muted">{` · ${place.area}`}</span> : null}
      </span>
      {place.landmark === null ? (
        <span className="slip-line">
          <Redacted />
        </span>
      ) : place.landmark ? (
        <span className="slip-line">{place.landmark}</span>
      ) : null}
    </li>
  );
}

function Stub({ stub }: { stub: SlipStub }) {
  const digits = (code: string | null) => (
    <p className={`code-digits${code ? '' : ' blank'}`} aria-hidden={code ? undefined : true}>
      {(code ?? '0000').split('').map((d, i) => (
        <span key={i}>{d}</span>
      ))}
    </p>
  );
  return (
    <div className="slip-stub" aria-label={t.slip.stub}>
      <div>
        <span className="slip-label">{t.slip.stub}</span>
        {stub.kind === 'code' ? <span className="sr-only">{stub.code.split('').join(' ')}</span> : null}
        {stub.kind === 'later' ? <p className="slip-stub-note">{t.slip.stubLater}</p> : null}
        {stub.kind === 'rider' ? <p className="slip-stub-note">{t.slip.stubHiddenRider}</p> : null}
        {stub.kind === 'hidden' ? <p className="slip-stub-note">{t.slip.stubHidden}</p> : null}
        {stub.kind === 'locked' ? (
          <p className="slip-stub-note">
            <Icon name="lock" /> {t.rider.codeLocked}
          </p>
        ) : null}
      </div>
      {stub.kind === 'code' ? <div aria-hidden="true">{digits(stub.code)}</div> : digits(null)}
    </div>
  );
}

export function Slip(props: SlipProps) {
  const {
    id,
    pickup,
    dropoff,
    price,
    priceNote,
    itemType,
    description,
    neededBy,
    payer,
    customerPhone,
    stub,
    status,
    compact,
    redactedCaption,
    label = t.slip.label,
  } = props;

  return (
    <article className={`slip${compact ? ' slip-compact' : ''}`} aria-label={`${label} ${id}`}>
      <header className="slip-head">
        <span className="slip-kicker">
          {t.app.name} {label}
        </span>
        <span className="row">
          {status}
          <span className="slip-id">{id}</span>
        </span>
      </header>
      <div className="slip-body">
        {redactedCaption ? (
          <p className="redacted-caption">
            <Icon name="lock" />
            {t.slip.redacted}
          </p>
        ) : null}
        <ol className="slip-route" aria-label={t.seller.reviewRoute}>
          <Stop label={t.slip.pickup} place={pickup} />
          <Stop label={t.slip.dropoff} place={dropoff} />
        </ol>

        {itemType !== undefined || neededBy !== undefined || payer !== undefined || customerPhone !== undefined ? (
          <dl className="slip-grid">
            {itemType !== undefined ? (
              <div className={description === undefined ? undefined : 'wide'}>
                <dt>{t.slip.item}</dt>
                <dd>
                  {itemType ? itemLabel(itemType) : '—'}
                  {description === null ? (
                    <>
                      {' '}
                      <Redacted short />
                    </>
                  ) : description ? (
                    <span className="muted">{` · ${description}`}</span>
                  ) : null}
                </dd>
              </div>
            ) : null}
            {neededBy !== undefined ? (
              <div>
                <dt>{t.slip.neededBy}</dt>
                <dd>
                  <time>{neededBy ? formatTime(neededBy) : '—'}</time>
                </dd>
              </div>
            ) : null}
            {payer !== undefined ? (
              <div>
                <dt>{t.slip.paidBy}</dt>
                <dd>{payer === 'seller' ? t.payer.sellerShort : payer === 'customer' ? t.payer.customerShort : '—'}</dd>
              </div>
            ) : null}
            {customerPhone !== undefined ? (
              <div className="wide">
                <dt>{t.slip.customer}</dt>
                <dd className="figures">{customerPhone === null ? <Redacted short /> : customerPhone ? formatPhone(customerPhone) : '—'}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        <div className="slip-price">
          <span className="slip-label">{t.slip.fee}</span>
          {price !== null ? (
            <span className="price">{formatNaira(price)}</span>
          ) : (
            <span className="price-tbc">{t.slip.priceTbc}</span>
          )}
          {priceNote ? <span className="price-note">{priceNote}</span> : null}
        </div>
      </div>
      {stub ? <Stub stub={stub} /> : null}
    </article>
  );
}
