import { useCallback, useEffect, useState } from 'react';
import { DESCRIPTION_MAX } from '../../config/pilot';
import {
  errorsFor,
  firstErrorField,
  validateDraft,
  type Errors,
  type FieldError,
  type FieldKey,
  type RequestDraft,
} from '../../domain/validation';
import { isProhibited, itemLabel, prohibitedSentence, t } from '../../i18n';

export const fieldId = (key: FieldKey) => `f-${key.replace('.', '-')}`;

export function errorText(error: FieldError, draft: RequestDraft): string {
  switch (error) {
    case 'itemNotAccepted':
      return isProhibited(draft.itemType)
        ? t.errors.itemNotAccepted(itemLabel(draft.itemType), prohibitedSentence())
        : t.errors.itemRequired;
    case 'descriptionTooLong':
      return t.errors.descriptionTooLong(DESCRIPTION_MAX);
    default:
      return t.errors[error];
  }
}

/**
 * Validation for one step. Errors show after the first try to continue, then
 * update as the seller types. On a failed try, focus moves to the first
 * field with a problem.
 */
export function useStepErrors(draft: RequestDraft, now: number, fields: readonly FieldKey[]) {
  const [tried, setTried] = useState(false);
  const [focusKey, setFocusKey] = useState<{ key: FieldKey } | null>(null);
  const all = validateDraft(draft, now);
  const stepErrors: Errors = errorsFor(all, fields);
  const shown: Errors = tried ? stepErrors : {};

  useEffect(() => {
    if (!focusKey) return;
    const el = document.getElementById(fieldId(focusKey.key));
    el?.focus();
    el?.scrollIntoView?.({ block: 'center' });
  }, [focusKey]);

  /** Returns true if the step is valid; otherwise shows errors and moves focus. */
  const check = useCallback((): boolean => {
    setTried(true);
    const first = firstErrorField(stepErrors);
    if (first) {
      setFocusKey({ key: first });
      return false;
    }
    return true;
  }, [stepErrors]);

  const msg = (key: FieldKey): string | undefined => {
    const e = shown[key];
    return e ? errorText(e, draft) : undefined;
  };

  const summary = (Object.keys(shown) as FieldKey[])
    .filter((k) => shown[k])
    .map((k) => ({ id: fieldId(k), message: errorText(shown[k] as FieldError, draft) }));

  return { check, msg, summary, stepErrors, tried, setTried };
}
