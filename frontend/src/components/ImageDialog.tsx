"use client";

import Image from "next/image";
import type { RefObject } from "react";
import { ClubIcon } from "./ClubIcon";

export function ImageDialog({ dialog, title, src, alt, onClose }: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  src: string;
  alt: string;
  onClose?: () => void;
}) {
  return (
    <dialog ref={dialog} onClose={() => onClose?.()} className="tour-dialog" aria-label={title}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <header><strong>{title}</strong><button type="button" aria-label="Zavřít ukázku"
        onClick={() => dialog.current?.close()}><ClubIcon name="close" /></button></header>
      <div><Image src={src} alt={alt} unoptimized width={1280} height={824} /></div>
    </dialog>
  );
}
