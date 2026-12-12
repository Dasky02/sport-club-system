import { useId, type InputHTMLAttributes } from "react";
import { HelpTip } from "./HelpTip";

export function FormField({ name, label, hint, error, ...input }: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id">) {
  const id = useId();
  return <div className="field">
    <div className="field-caption"><label htmlFor={id}>{label}</label>{hint && <HelpTip label={`Nápověda pro pole ${label}`}>{hint}</HelpTip>}</div>
    <input {...input} id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
    {error && <span id={`${id}-error`} className="field-error">{error}</span>}
  </div>;
}
