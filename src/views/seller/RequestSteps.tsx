import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  ITEM_TYPES,
  LGAS,
  PROHIBITED_IN_ITEM_LIST,
  PROHIBITED_ITEMS,
  DESCRIPTION_MAX,
  type LgaId,
} from '../../config/pilot';
import { Icon } from '../../components/Icon';
import { CheckboxField, ErrorSummary, RadioGroup, SelectField, TextField } from '../../components/Fields';
import { Notice } from '../../components/Notice';
import { Slip } from '../../components/Slip';
import { ApiError, NetworkError, api } from '../../data/api';
import { motorcycleRuleLgas } from '../../domain/eligibility';
import { formatNaira } from '../../domain/format';
import { ruleAreaNames } from '../../domain/messages';
import { lookupPrice } from '../../domain/price';
import { formatTime, slotsFor } from '../../domain/time';
import type { ItemChoice, Payer } from '../../domain/types';
import { STEP_FIELDS, draftToInput, firstErrorField, validateDraft, type RequestDraft } from '../../domain/validation';
import { useApiData, useNow } from '../../hooks/useApi';
import { isProhibited, prohibitedSentence, itemLabel, t } from '../../i18n';
import { useDraft } from './draft';
import { fieldId, useStepErrors } from './formErrors';

const TOTAL_STEPS = 3;

function StepHeader({ step, title }: { step: 1 | 2 | 3; title: string }) {
  return (
    <div className="page-header">
      <ol className="steps" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <li key={n} data-done={n <= step ? 'true' : 'false'} />
        ))}
      </ol>
      <p className="step-label">
        {t.seller.steps.label(step, TOTAL_STEPS)} · {title}
      </p>
    </div>
  );
}

function LgaOptions() {
  return (
    <>
      {LGAS.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name ?? t.lga.notSure}
        </option>
      ))}
    </>
  );
}

/** When the seller arrives on a step from a failed send, show its errors at once. */
function useValidateOnArrival(check: () => boolean) {
  const location = useLocation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    if ((location.state as { validate?: boolean } | null)?.validate) {
      done.current = true;
      check();
    }
  }, [location.state, check]);
}

/* ------------------------------------------------------------------ */
/* Step 1: route and price (this is the seller home page)              */
/* ------------------------------------------------------------------ */

export function RouteStep() {
  const { draft, update, ready } = useDraft();
  const now = useNow(5000);
  const navigate = useNavigate();
  const { data: intake } = useApiData(() => api.seller.getIntake(), []);
  const { check, msg, summary } = useStepErrors(draft, now, STEP_FIELDS.route);
  useValidateOnArrival(check);

  if (!ready) return <p className="spinner-line">{t.app.loading}</p>;

  if (intake?.paused) {
    return (
      <>
        <h1 className="intro-line">{t.seller.intro}</h1>
        <Notice tone="attention" title={t.seller.pausedTitle} role="status">
          <p>{t.seller.pausedBody}</p>
        </Notice>
        <p>
          <Link to="/deliveries">{t.seller.nav.deliveries}</Link>
        </p>
      </>
    );
  }

  const setPlace = (which: 'pickup' | 'dropoff', key: 'lga' | 'area' | 'landmark', value: string) =>
    update((d) => ({ ...d, [which]: { ...d[which], [key]: value } }));

  const quote =
    draft.pickup.lga && draft.dropoff.lga
      ? lookupPrice(draft.pickup.lga as LgaId, draft.dropoff.lga as LgaId)
      : null;

  const placeFields = (which: 'pickup' | 'dropoff') => (
    <fieldset className="card stack">
      <legend className="sr-only">{which === 'pickup' ? t.seller.pickup : t.seller.dropoff}</legend>
      <h2 aria-hidden="true" className="place-title">
        <Icon name={which === 'pickup' ? 'dot' : 'ring'} />
        {which === 'pickup' ? t.seller.pickup : t.seller.dropoff}
      </h2>
      <SelectField
        id={fieldId(`${which}.lga`)}
        label={t.seller.lgaLabel}
        placeholder={t.lga.choose}
        value={draft[which].lga}
        error={msg(`${which}.lga`)}
        onChange={(v) => setPlace(which, 'lga', v)}
      >
        <LgaOptions />
      </SelectField>
      <TextField
        id={fieldId(`${which}.area`)}
        label={t.seller.areaLabel}
        hint={which === 'pickup' ? t.seller.areaHint : undefined}
        value={draft[which].area}
        error={msg(`${which}.area`)}
        maxLength={60}
        onChange={(v) => setPlace(which, 'area', v)}
      />
      <TextField
        id={fieldId(`${which}.landmark`)}
        label={t.seller.landmarkLabel}
        hint={t.seller.landmarkHint}
        value={draft[which].landmark}
        error={msg(`${which}.landmark`)}
        maxLength={80}
        onChange={(v) => setPlace(which, 'landmark', v)}
      />
    </fieldset>
  );

  return (
    <form
      noValidate
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (check()) navigate('/request/item');
      }}
    >
      <h1 className="intro-line">{t.seller.intro}</h1>
      <StepHeader step={1} title={t.seller.steps.route} />
      <ErrorSummary items={summary} />
      {placeFields('pickup')}
      {placeFields('dropoff')}

      <section aria-live="polite" aria-labelledby="price-heading">
        <h2 id="price-heading" className="sr-only">
          {t.seller.priceHeading}
        </h2>
        {quote === null ? (
          <div className="price-panel pending">
            <span className="muted">{t.seller.pricePending}</span>
          </div>
        ) : quote.kind === 'fixed' ? (
          <div className="price-panel">
            <span className="slip-label">{t.slip.fee}</span>
            <span className="price">{formatNaira(quote.amount)}</span>
            <span>{t.seller.priceFixedNote}</span>
            <span className="muted small">{t.seller.sampleFigures}</span>
          </div>
        ) : (
          <div className="price-panel operator">
            <strong>{t.seller.priceOperator}</strong>
            <span>{t.seller.priceOperatorNote}</span>
          </div>
        )}
      </section>

      <button type="submit" className="btn btn-primary btn-block">
        {t.seller.nextItem}
        <Icon name="chevronRight" />
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2: item and customer                                           */
/* ------------------------------------------------------------------ */

export function ItemStep() {
  const { draft, update, ready } = useDraft();
  const now = useNow(5000);
  const navigate = useNavigate();
  const { check, msg, summary } = useStepErrors(draft, now, STEP_FIELDS.item);
  useValidateOnArrival(check);

  // Step 1 must be complete first.
  const routeErrors = firstErrorField(
    Object.fromEntries(
      Object.entries(validateDraft(draft, now)).filter(([k]) => (STEP_FIELDS.route as readonly string[]).includes(k)),
    ),
  );
  useEffect(() => {
    if (ready && routeErrors) navigate('/', { replace: true, state: { validate: true } });
  }, [ready, routeErrors, navigate]);

  if (!ready) return <p className="spinner-line">{t.app.loading}</p>;

  const slots = slotsFor(now);
  const prohibited = isProhibited(draft.itemType);
  const set = (patch: Partial<RequestDraft>) => update((d) => ({ ...d, ...patch }));

  return (
    <form
      noValidate
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (check()) navigate('/request/review');
      }}
    >
      <Link to="/" className="back-link">
        <Icon name="chevronLeft" />
        {t.common.back}
      </Link>
      <h1>{t.seller.steps.item}</h1>
      <StepHeader step={2} title={t.seller.steps.item} />
      <ErrorSummary items={summary} />

      <div className="card stack">
        <SelectField
          id={fieldId('itemType')}
          label={t.seller.itemType}
          placeholder={t.seller.itemTypeChoose}
          value={draft.itemType}
          error={msg('itemType')}
          onChange={(v) => set({ itemType: v })}
        >
          {ITEM_TYPES.map((id) => (
            <option key={id} value={id}>
              {t.items[id]}
            </option>
          ))}
          <optgroup label={t.seller.itemNotAccepted}>
            {PROHIBITED_IN_ITEM_LIST.map((id) => (
              <option key={id} value={id}>
                {`${t.prohibited[id]} (${t.seller.itemNotAccepted.toLowerCase()})`}
              </option>
            ))}
          </optgroup>
        </SelectField>

        {prohibited && !msg('itemType') ? (
          <Notice tone="error" title={t.seller.itemNotAccepted} role="alert">
            <p>{t.errors.itemNotAccepted(itemLabel(draft.itemType as ItemChoice), prohibitedSentence())}</p>
          </Notice>
        ) : null}

        <TextField
          id={fieldId('description')}
          label={
            <>
              {t.seller.description}
              {draft.itemType === 'other' ? null : <span className="muted">{` (${t.common.optional})`}</span>}
            </>
          }
          hint={draft.itemType === 'other' ? t.seller.descriptionHintOther : t.seller.descriptionHint}
          value={draft.description}
          error={msg('description')}
          maxLength={DESCRIPTION_MAX}
          onChange={(v) => set({ description: v })}
        />
      </div>

      <div className="card stack">
        <TextField
          id={fieldId('customerPhone')}
          label={t.seller.customerPhone}
          hint={t.seller.customerPhoneHint}
          type="tel"
          inputMode="tel"
          value={draft.customerPhone}
          error={msg('customerPhone')}
          maxLength={20}
          onChange={(v) => set({ customerPhone: v })}
        />
      </div>

      <div className="card stack">
        {slots.length === 0 ? (
          <Notice tone="attention" title={t.seller.neededBy}>
            <p>{t.seller.noSlots}</p>
          </Notice>
        ) : (
          <RadioGroup
            id={fieldId('neededBy')}
            name="neededBy"
            label={t.seller.neededBy}
            value={draft.neededBy !== null && slots.includes(draft.neededBy) ? String(draft.neededBy) : ''}
            error={msg('neededBy')}
            grid
            options={slots.map((s) => ({ value: String(s), label: <time>{t.common.by(formatTime(s))}</time> }))}
            onChange={(v) => set({ neededBy: Number(v) })}
          />
        )}
      </div>

      <div className="card stack">
        <RadioGroup
          id={fieldId('payer')}
          name="payer"
          label={t.seller.whoPays}
          hint={t.seller.whoPaysNote}
          value={draft.payer === 'seller' || draft.payer === 'customer' ? draft.payer : ''}
          error={msg('payer')}
          options={[
            { value: 'seller', label: t.payer.seller },
            { value: 'customer', label: t.payer.customer },
          ]}
          onChange={(v) => set({ payer: v })}
        />
      </div>

      <button type="submit" className="btn btn-primary btn-block" aria-disabled={prohibited || undefined}>
        {t.seller.nextReview}
        <Icon name="chevronRight" />
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3: review, consent and send                                    */
/* ------------------------------------------------------------------ */

export function ReviewStep() {
  const { draft, update, ready, clientKey, startOver } = useDraft();
  const now = useNow(5000);
  const navigate = useNavigate();
  const { data: settings } = useApiData(() => api.demo.getSettings(), []);
  const { check, msg, summary } = useStepErrors(draft, now, STEP_FIELDS.review);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);

  const earlier = firstErrorField(
    Object.fromEntries(
      Object.entries(validateDraft(draft, now)).filter(([k]) =>
        ([...STEP_FIELDS.route, ...STEP_FIELDS.item] as string[]).includes(k),
      ),
    ),
  );
  useEffect(() => {
    if (!ready || sending || sent.current || !earlier) return;
    const toRoute = (STEP_FIELDS.route as readonly string[]).includes(earlier);
    navigate(toRoute ? '/' : '/request/item', { replace: true, state: { validate: true } });
  }, [ready, earlier, navigate, sending]);

  useEffect(() => {
    if (sendError) errorRef.current?.focus();
  }, [sendError]);

  if (!ready) return <p className="spinner-line">{t.app.loading}</p>;

  const quote =
    draft.pickup.lga && draft.dropoff.lga ? lookupPrice(draft.pickup.lga as LgaId, draft.dropoff.lga as LgaId) : null;
  const ruleLgas =
    draft.pickup.lga && draft.dropoff.lga ? motorcycleRuleLgas(draft.pickup.lga as LgaId, draft.dropoff.lga as LgaId) : [];
  const policy = settings?.motorcyclePolicy ?? 'notice';

  const setSeller = (key: 'businessName' | 'whatsapp', v: string) =>
    update((d) => ({ ...d, seller: { ...d.seller, [key]: v } }));
  const setConsent = (key: 'itemRules' | 'shareDetails', v: boolean) =>
    update((d) => {
      const consent = { ...d.consent, [key]: v };
      consent.at = consent.itemRules && consent.shareDetails ? api.now() : null;
      return { ...d, consent };
    });

  async function send() {
    setSendError(null);
    if (!check()) return;
    setSending(true);
    try {
      const input = draftToInput(draft);
      const { id } = await api.seller.createRequest(input, clientKey);
      sent.current = true;
      await api.device.saveSeller(input.seller);
      startOver();
      navigate(`/order/${id}`, { state: { justSent: true } });
    } catch (e) {
      if (e instanceof NetworkError) setSendError(t.common.notSentOffline);
      else if (e instanceof ApiError && e.code === 'paused') setSendError(t.errors.paused);
      else if (e instanceof ApiError && e.code === 'invalid_input') {
        setSendError(null);
        navigate('/request/item', { state: { validate: true } });
      } else setSendError(t.common.notSentGeneric);
    } finally {
      setSending(false);
    }
  }

  const sendLabel = quote?.kind === 'operator' ? t.seller.askPrice : t.seller.send;

  return (
    <form
      noValidate
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sending) void send();
      }}
    >
      <Link to="/request/item" className="back-link">
        <Icon name="chevronLeft" />
        {t.common.back}
      </Link>
      <h1>{t.seller.steps.review}</h1>
      <StepHeader step={3} title={t.seller.steps.review} />
      <ErrorSummary items={summary} />

      <Slip
        id={t.seller.nav.newRequest}
        pickup={{ ...draft.pickup, lga: draft.pickup.lga as LgaId | '' }}
        dropoff={{ ...draft.dropoff, lga: draft.dropoff.lga as LgaId | '' }}
        price={quote?.kind === 'fixed' ? quote.amount : null}
        priceNote={quote?.kind === 'fixed' ? t.seller.priceFixedNote : t.seller.priceOperator}
        itemType={draft.itemType as ItemChoice | ''}
        description={draft.description}
        neededBy={draft.neededBy}
        payer={draft.payer as Payer | ''}
        customerPhone={draft.customerPhone}
        stub={{ kind: 'later' }}
      />
      <p className="row">
        <Link to="/">{t.seller.edit} {t.seller.steps.route.toLowerCase()}</Link>
        <span aria-hidden="true">·</span>
        <Link to="/request/item">{t.seller.edit} {t.seller.steps.item.toLowerCase()}</Link>
      </p>

      {ruleLgas.length > 0 ? (
        <Notice tone="attention" title={t.seller.motorcycleTitle}>
          <p>
            {policy === 'block'
              ? t.seller.motorcycleBlock(ruleAreaNames(ruleLgas))
              : t.seller.motorcycleNotice(ruleAreaNames(ruleLgas))}
          </p>
        </Notice>
      ) : null}

      <fieldset className="card stack">
        <legend className="sr-only">{t.seller.yourDetails}</legend>
        <h2 aria-hidden="true">{t.seller.yourDetails}</h2>
        <p className="muted">{t.seller.yourDetailsNote}</p>
        <TextField
          id={fieldId('seller.businessName')}
          label={t.seller.businessName}
          value={draft.seller.businessName}
          error={msg('seller.businessName')}
          maxLength={60}
          onChange={(v) => setSeller('businessName', v)}
        />
        <TextField
          id={fieldId('seller.whatsapp')}
          label={t.seller.whatsapp}
          hint={t.seller.whatsappHint}
          type="tel"
          inputMode="tel"
          value={draft.seller.whatsapp}
          error={msg('seller.whatsapp')}
          maxLength={20}
          onChange={(v) => setSeller('whatsapp', v)}
        />
      </fieldset>

      <section className="card" aria-labelledby="rules-title">
        <h2 id="rules-title">{t.seller.rulesTitle}</h2>
        <ul>
          {PROHIBITED_ITEMS.map((id) => (
            <li key={id}>{t.prohibited[id]}</li>
          ))}
        </ul>
        <p className="muted small">{t.seller.rulesNote}</p>
      </section>

      <fieldset className="card stack">
        <legend className="sr-only">{t.seller.consentTitle}</legend>
        <h2 aria-hidden="true">{t.seller.consentTitle}</h2>
        <CheckboxField
          id={fieldId('consent.itemRules')}
          label={t.seller.consentItems}
          checked={draft.consent.itemRules}
          error={msg('consent.itemRules')}
          onChange={(v) => setConsent('itemRules', v)}
        />
        <CheckboxField
          id={fieldId('consent.shareDetails')}
          label={t.seller.consentShare}
          checked={draft.consent.shareDetails}
          error={msg('consent.shareDetails')}
          onChange={(v) => setConsent('shareDetails', v)}
        />
      </fieldset>

      {sendError ? (
        <div ref={errorRef} tabIndex={-1}>
          <Notice tone="error" title={t.common.notSent} role="alert">
            <p>{sendError}</p>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <Icon name="refresh" />
              {t.common.retry}
            </button>
          </Notice>
        </div>
      ) : null}

      {!sendError ? (
        <button type="submit" className="btn btn-primary btn-block" aria-disabled={sending || undefined}>
          {sending ? t.common.sending : sendLabel}
        </button>
      ) : null}
    </form>
  );
}
