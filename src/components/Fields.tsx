import type { ReactNode } from 'react';
import { t } from '../i18n';
import { Icon } from './Icon';

/** Shared bits for a labelled field with hint and error, linked for screen readers. */
function describedBy(id: string, hint?: ReactNode, error?: string) {
  return [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <span className="field-error" id={`${id}-error`}>
      <Icon name="alert" />
      <span>
        <span className="sr-only">{t.common.errorPrefix} </span>
        {error}
      </span>
    </span>
  );
}

interface BaseProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
}

export function TextField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  type = 'text',
  inputMode,
  autoComplete = 'off',
  maxLength,
  className,
}: BaseProps & {
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'tel' | 'number';
  inputMode?: 'text' | 'tel' | 'numeric' | 'decimal';
  autoComplete?: string;
  maxLength?: number;
  className?: string;
}) {
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      <FieldError id={id} error={error} />
      <input
        id={id}
        className={`input${className ? ` ${className}` : ''}`}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  placeholder,
  children,
}: BaseProps & {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  children: ReactNode;
}) {
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      <FieldError id={id} error={error} />
      <select
        id={id}
        className="select"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {children}
      </select>
    </div>
  );
}

/** Radio buttons in a fieldset. The first input carries `id`, so focus can move to the group. */
export function RadioGroup<V extends string>({
  id,
  label,
  hint,
  error,
  name,
  value,
  options,
  onChange,
  grid,
}: BaseProps & {
  name: string;
  value: V | '';
  options: { value: V; label: ReactNode }[];
  onChange: (v: V) => void;
  grid?: boolean;
}) {
  return (
    <fieldset
      className={`field${error ? ' field-invalid' : ''}`}
      aria-describedby={describedBy(id, hint, error)}
      aria-invalid={error ? true : undefined}
    >
      <legend className="field-label">{label}</legend>
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      <FieldError id={id} error={error} />
      <div className={grid ? 'choice-grid' : undefined}>
        {options.map((o, i) => (
          <label className="choice" key={o.value}>
            <input
              type="radio"
              id={i === 0 ? id : undefined}
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CheckboxField({
  id,
  label,
  error,
  checked,
  onChange,
}: {
  id: string;
  label: ReactNode;
  error?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <FieldError id={id} error={error} />
      <label className="choice" htmlFor={id}>
        <input
          type="checkbox"
          id={id}
          checked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{label}</span>
      </label>
    </div>
  );
}

/** Summary of errors at the top of a form, announced to screen readers. */
export function ErrorSummary({ items }: { items: { id: string; message: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="error-summary" role="alert" tabIndex={-1}>
      <h2>{items.length === 1 ? items[0]?.message : t.common.errorSummary(items.length)}</h2>
      {items.length > 1 ? (
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              <a
                href={`#${i.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(i.id)?.focus();
                }}
              >
                {i.message}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
