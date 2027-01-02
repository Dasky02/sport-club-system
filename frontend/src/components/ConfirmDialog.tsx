"use client";

import Dialog from "@mui/material/Dialog";
import { useId, useState } from "react";

type Confirmation = {
  title: string;
  description: string;
  accept: string;
  cancel: string;
  action: () => void;
};

export function useConfirmation() {
  const [request, confirm] = useState<Confirmation | null>(null);
  const title = useId();
  const description = useId();
  const dismiss = () => confirm(null);
  const dialog = request && <Dialog open onClose={dismiss} aria-labelledby={title} aria-describedby={description}
    slotProps={{ paper: { className: "confirm-dialog" } }}>
    <h2 id={title}>{request.title}</h2>
    <p id={description}>{request.description}</p>
    <div className="actions">
      <button type="button" className="button button-secondary" autoFocus onClick={dismiss}>{request.cancel}</button>
      <button type="button" className="button button-danger" onClick={() => {
        dismiss();
        request.action();
      }}>{request.accept}</button>
    </div>
  </Dialog>;
  return { confirm, dialog };
}
