"use client";
import { useState, useTransition, type ReactNode } from "react";
import type { State } from "@/app/actions";
import { Copy } from "./client";

type Action = (prev: State, form: FormData) => Promise<State>;

/** Formulär som behåller det man skrivit om något är fel. */
export function ActionForm({ action, children, submit, pending: busy = "Sparar …", quiet, className = "space-y-4", clear }: {
  action: Action; children?: ReactNode; submit: string; pending?: string; quiet?: boolean; className?: string; clear?: boolean;
}) {
  const [state, setState] = useState<State>({});
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        start(async () => {
          const r = await action({}, data);
          setState(r ?? {});
          if (r?.ok && clear) form.reset();
        });
      }}
    >
      {children}
      <div aria-live="polite">
        {state.error && <p className="mb-3 rounded-md bg-bad-bg px-3 py-2 font-medium text-bad">{state.error}</p>}
        {state.ok && <p className="mb-3 rounded-md bg-mint px-3 py-2 font-medium text-brand-dark">{state.ok}</p>}
      </div>
      {state.script && <Script text={state.script} />}
      <button className={quiet ? "btn-quiet" : "btn"} disabled={pending}>{pending ? busy : submit}</button>
    </form>
  );
}

const Script = ({ text }: { text: string }) => (
  <div className="mb-4">
    <label htmlFor="skript" className="mb-1 block font-semibold">Skriptet</label>
    <textarea id="skript" readOnly rows={5} value={text} className="mb-3 font-mono text-base" onFocus={(e) => e.target.select()} />
    <Copy text={text} label="Kopiera skriptet" />
  </div>
);

export function Field({ label, hint, children, id }: { label: string; hint?: ReactNode; id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {hint && <p id={id + "-hint"} className="mb-1.5 text-base text-soft">{hint}</p>}
      {children}
    </div>
  );
}

type InputProps = { name: string; label: string; hint?: ReactNode; suffix?: string; prefix?: string } & Omit<React.ComponentProps<"input">, "prefix">;
export function Input({ name, label, hint, suffix, prefix = "", ...rest }: InputProps) {
  const id = prefix + name;
  return (
    <Field id={id} label={label + (suffix ? ` (${suffix})` : "")} hint={hint}>
      <input id={id} name={name} aria-describedby={hint ? id + "-hint" : undefined} autoComplete="off" {...rest} />
    </Field>
  );
}
export const Money = (p: InputProps) => <Input inputMode="decimal" suffix="kr" {...p} />;

export function Select({ name, label, hint, options, prefix = "", ...rest }: { name: string; label: string; hint?: ReactNode; prefix?: string; options: [string, string][] } & React.ComponentProps<"select">) {
  const id = prefix + name;
  return (
    <Field id={id} label={label} hint={hint}>
      <select id={id} name={name} aria-describedby={hint ? id + "-hint" : undefined} {...rest}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </Field>
  );
}
export function Check({ name, label, hint, ...rest }: { name: string; label: string; hint?: string } & React.ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-1.5">
      <input type="checkbox" name={name} className="mt-0.5" {...rest} />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-base text-soft">{hint}</span>}</span>
    </label>
  );
}
