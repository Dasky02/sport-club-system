"use client";

import { useId, type ReactNode } from "react";

export function HelpTip({ label, caption, children }: { label: string; caption?: string; children: ReactNode }) {
  const id = useId();
  return <>
    <button className={caption ? "text-button" : "help-trigger"} type="button" popoverTarget={id} aria-label={label}>
      <span aria-hidden="true">{caption ?? "?"}</span>
    </button>
    <span className="help-tip" popover="auto" id={id}>{children}</span>
  </>;
}
