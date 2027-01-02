import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { phoneHelp } from "./phone";
import { HelpTip } from "./HelpTip";

type FieldProps = {
  label: string;
  hint?: string;
  help?: string;
  error?: string;
};

export function FieldLayout({ label, hint, help, error, describedBy, children }: FieldProps & {
  describedBy?: string;
  children: (id: string, description?: string) => ReactNode;
}) {
  const id = useId();
  const description = [describedBy, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return <div className="field">
    <div className="field-label">
      <label htmlFor={id}>{label}</label>
      {help && <HelpTip label={`Nápověda pro pole ${label}`}>{help}</HelpTip>}
    </div>
    {hint && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
    {children(id, description || undefined)}
    {error && <span id={`${id}-error`} className="field-error">{error}</span>}
  </div>;
}

export function FormField({ name, label, hint, help, error, ...input }: FieldProps & {
  name: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id">) {
  if (input.type === "tel") {
    help ??= phoneHelp;
    input.placeholder ??= "+420 777 12 25 36";
  }
  return <FieldLayout label={label} hint={hint} help={help} error={error} describedBy={input["aria-describedby"]}>
    {(id, description) => <input {...input} id={id} name={name}
      aria-invalid={error ? true : input["aria-invalid"]} aria-describedby={description} />}
  </FieldLayout>;
}
