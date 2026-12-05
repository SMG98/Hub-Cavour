"use client";

import { createContext, useActionState, useContext, useId, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form-state";

type Ctx = { values: Record<string, string>; errors: Record<string, string> };
const FormCtx = createContext<Ctx>({ values: {}, errors: {} });

export function useField(name: string, fallback?: string | null) {
  const { values, errors } = useContext(FormCtx);
  return { defaultValue: values[name] ?? fallback ?? "", error: errors[name] };
}

export function ActionForm({
  action,
  defaults = {},
  children,
  className = "space-y-4",
  ariaLabel,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  defaults?: Record<string, string | number | null | undefined>;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const base: Record<string, string> = {};
  for (const [k, v] of Object.entries(defaults)) if (v != null) base[k] = String(v);
  const values = state.values ?? base;
  return (
    <FormCtx.Provider value={{ values, errors: state.fieldErrors ?? {} }}>
      <form key={state.nonce ?? 0} action={formAction} className={className} aria-label={ariaLabel} noValidate>
        {state.error && (
          <div role="alert" className="alert-error">
            {state.error}
          </div>
        )}
        {state.ok && !state.error && (
          <div role="status" className="alert-ok">
            {state.ok}
          </div>
        )}
        {children}
      </form>
    </FormCtx.Provider>
  );
}

function FieldShell({
  id,
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-red-700" aria-hidden> *</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

type InputProps = {
  name: string;
  label: string;
  defaultValue?: string | number | null;
  hint?: string;
  required?: boolean;
  className?: string;
  placeholder?: string;
  type?: "text" | "email" | "tel" | "date" | "month" | "password" | "search";
  autoComplete?: string;
  autoFocus?: boolean;
};

export function TextField({ name, label, defaultValue, hint, required, className, placeholder, type = "text", autoComplete, autoFocus }: InputProps) {
  const id = useId();
  const f = useField(name, defaultValue == null ? null : String(defaultValue));
  return (
    <FieldShell id={id} label={label} hint={hint} error={f.error} required={required} className={className}>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={f.defaultValue}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={f.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="input"
      />
    </FieldShell>
  );
}

export function MoneyField({ name, label, defaultValue, hint, required, className }: InputProps) {
  const id = useId();
  const f = useField(name, defaultValue == null ? null : String(defaultValue));
  return (
    <FieldShell id={id} label={label} hint={hint} error={f.error} required={required} className={className}>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-stone-500">R$</span>
        <input
          id={id}
          name={name}
          type="text"
          inputMode="decimal"
          placeholder="0,00"
          defaultValue={f.defaultValue}
          required={required}
          aria-invalid={f.error ? true : undefined}
          aria-describedby={f.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="input pl-10 tabular-nums"
        />
      </div>
    </FieldShell>
  );
}

export function TextArea({ name, label, defaultValue, hint, className }: InputProps) {
  const id = useId();
  const f = useField(name, defaultValue == null ? null : String(defaultValue));
  return (
    <FieldShell id={id} label={label} hint={hint} error={f.error} className={className}>
      <textarea id={id} name={name} rows={3} defaultValue={f.defaultValue} className="input" />
    </FieldShell>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  required,
  placeholder,
  hint,
  className,
}: InputProps & { options: { value: string; label: string }[] }) {
  const id = useId();
  const f = useField(name, defaultValue == null ? null : String(defaultValue));
  return (
    <FieldShell id={id} label={label} hint={hint} error={f.error} required={required} className={className}>
      <select
        id={id}
        name={name}
        defaultValue={f.defaultValue}
        required={required}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={f.error ? `${id}-error` : undefined}
        className="input"
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

/** Escolha de categoria com opção de criar uma nova no mesmo fluxo. */
export function CategoryPicker({
  categories,
  defaultValue,
  required = true,
  label = "Categoria",
  allowEmpty = false,
  name = "categoryId",
}: {
  categories: { id: number; name: string; archivedAt?: string | null }[];
  defaultValue?: number | null;
  required?: boolean;
  label?: string;
  allowEmpty?: boolean;
  name?: string;
}) {
  const id = useId();
  const newId = useId();
  const f = useField(name, defaultValue == null ? null : String(defaultValue));
  const nf = useField("newCategoryName");
  const [creating, setCreating] = useState(Boolean(nf.defaultValue));
  return (
    <div className="space-y-2">
      <FieldShell id={id} label={label} error={f.error} required={required}>
        <select
          id={id}
          name={creating ? undefined : name}
          defaultValue={creating ? "__new__" : f.defaultValue}
          onChange={(e) => setCreating(e.target.value === "__new__")}
          aria-invalid={f.error ? true : undefined}
          className="input"
        >
          <option value="">{allowEmpty ? "Sem categoria padrão" : "Escolha…"}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.archivedAt ? " (arquivada)" : ""}
            </option>
          ))}
          {!allowEmpty && <option value="__new__">+ Nova categoria…</option>}
        </select>
      </FieldShell>
      {creating && (
        <FieldShell id={newId} label="Nome da nova categoria" error={nf.error ?? undefined} required>
          <input id={newId} name="newCategoryName" defaultValue={nf.defaultValue} className="input" autoFocus />
        </FieldShell>
      )}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary", small = false }: { children: ReactNode; variant?: "primary" | "danger" | "secondary"; small?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={`btn btn-${variant} ${small ? "btn-sm" : ""}`}>
      {pending ? "Salvando…" : children}
    </button>
  );
}

/** Botão que envia uma ação simples (arquivar, excluir) com confirmação inline em dois passos. */
export function ConfirmAction({
  action,
  fields,
  label,
  confirmLabel,
  variant = "secondary",
  small = false,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  fields: Record<string, string | number>;
  label: string;
  confirmLabel?: string;
  variant?: "secondary" | "danger";
  small?: boolean;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const [armed, setArmed] = useState(false);
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {confirmLabel && !armed ? (
        <button type="button" className={`btn btn-${variant} ${small ? "btn-sm" : ""}`} onClick={() => setArmed(true)}>
          {label}
        </button>
      ) : (
        <span className="inline-flex gap-2">
          <SubmitButton variant={variant} small={small}>{confirmLabel ?? label}</SubmitButton>
          {confirmLabel && (
            <button type="button" className={`btn btn-ghost ${small ? "btn-sm" : ""}`} onClick={() => setArmed(false)}>
              Cancelar
            </button>
          )}
        </span>
      )}
      {state.error && (
        <p role="alert" className="field-error">
          {state.error}
        </p>
      )}
    </form>
  );
}
