"use client";

import { useId, type ReactNode } from "react";

export function HelpTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return <>
    <button className="help-trigger" type="button" popoverTarget={id} aria-label={label}>
      <span aria-hidden="true">?</span>
    </button>
    <span className="help-tip" popover="auto" id={id}>{children}</span>
  </>;
}
