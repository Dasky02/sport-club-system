"use client";

import Drawer from "@mui/material/Drawer";
import { useId, useRef, type ReactNode } from "react";
import { ClubIcon } from "../ClubIcon";

export function RecordDrawer({ title, open, onClose, children }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode;
}) {
  const heading = useId();
  const content = useRef<HTMLDivElement>(null);
  const close = () => {
    if (!content.current?.querySelector('[aria-busy="true"]')) onClose();
  };
  return <Drawer anchor="right" open={open}
    onClose={(_event, reason) => {
      if (reason === "backdropClick" || !content.current?.querySelector(".help-tip:popover-open")) close();
    }}
    slotProps={{ paper: { className: "record-drawer", "aria-labelledby": heading } }}>
    <header className="record-drawer-header">
      <h2 id={heading}>{title}</h2>
      <button className="record-drawer-close" type="button" aria-label="Zavřít panel" onClick={close}><ClubIcon name="close" /></button>
    </header>
    <div className="record-drawer-content" ref={content}>{children}</div>
  </Drawer>;
}
