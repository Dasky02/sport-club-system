import { useId, type InputHTMLAttributes } from "react";
import { phoneHelp } from "./phone";
import { HelpTip } from "./HelpTip";

export function FormField({ name, label, hint, help, error, ...input }: {
  name: string;
  label: string;
  hint?: string;
  help?: string;
  error?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id">) {
  const id = useId();
  if (input.type === "tel") {
    help ??= phoneHelp;
    input.placeholder ??= "+420 777 12 25 36";
  }
  const describedBy = [input["aria-describedby"], hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return <div className="field">
    <div className="field-label">
      <label htmlFor={id}>{label}</label>
      {help && <HelpTip label={`Nápověda pro pole ${label}`}>{help}</HelpTip>}
    </div>
    {hint && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
    <input {...input} id={id} name={name} aria-invalid={error ? true : input["aria-invalid"]} aria-describedby={describedBy || undefined} />
    {error && <span id={`${id}-error`} className="field-error">{error}</span>}
  </div>;
}
