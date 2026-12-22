"use client";

import { useConfirmation } from "../ConfirmDialog";
import Drawer from "@mui/material/Drawer";
import { useId, useRef, type ReactNode } from "react";
import { ClubIcon } from "../ClubIcon";

export function RecordDrawer({ title, open, onClose, children }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode;
}) {
  const heading = useId();
  const content = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const { confirm, dialog } = useConfirmation();
  const close = () => {
    if (content.current?.querySelector('[aria-busy="true"]')) return;
    if (!dirty.current) return onClose();
    confirm({
      title: "Zahodit rozepsané změny?",
      description: title + " · Neuložené údaje se ztratí.",
      accept: "Zahodit změny", cancel: "Pokračovat v úpravách", action: onClose,
    });
  };
  return <Drawer anchor="right" open={open} onTransitionEnter={() => { dirty.current = false; }}
    onClose={(_event, reason) => {
      if (reason === "backdropClick" || !content.current?.querySelector(".help-tip:popover-open")) close();
    }}
    slotProps={{ paper: { className: "record-drawer", "aria-labelledby": heading } }}>
    <header className="record-drawer-header">
      <h2 id={heading}>{title}</h2>
      <button className="record-drawer-close" type="button" aria-label="Zavřít panel" onClick={close}><ClubIcon name="close" /></button>
    </header>
    <div className="record-drawer-content" ref={content}
      onChangeCapture={(event) => {
        if (event.currentTarget.contains(event.target as Node)) dirty.current = true;
      }}
      onClickCapture={(event) => {
        if (event.target instanceof Element && event.target.closest("[data-drawer-cancel]") &&
            event.currentTarget.contains(event.target)) {
          event.stopPropagation();
          close();
        }
      }}>{children}</div>
    {open && dialog}
  </Drawer>;
}
