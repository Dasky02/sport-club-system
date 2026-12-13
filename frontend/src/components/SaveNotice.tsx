"use client";

import Snackbar from "@mui/material/Snackbar";
import Link, { type LinkProps } from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ClubIcon } from "./ClubIcon";
import { useAuth } from "@/context/AuthContext";

type NoticeAction = { label: string; href: LinkProps["href"] };
type Notify = (message: string, action?: NoticeAction) => void;
type Notice = { id: number; message: string; action?: NoticeAction; open: boolean };

const SaveNoticeContext = createContext<Notify | null>(null);

function NoticePopup({ open, onClose, message, details, action, error = false, autoHideDuration }: {
  open: boolean; onClose: () => void; message: string; details?: string[]; action?: ReactNode;
  error?: boolean; autoHideDuration?: number;
}) {
  return <Snackbar open={open}
    anchorOrigin={error ? { vertical: "top", horizontal: "center" } : { vertical: "bottom", horizontal: "right" }}
    autoHideDuration={autoHideDuration} onClose={(_event, reason) => { if (reason !== "clickaway") onClose(); }}>
    <div className={error ? "notice-popup notice-popup-error" : "notice-popup"}>
      <span className="notice-popup-icon"><ClubIcon name={error ? "error" : "check"} /></span>
      <div className="notice-popup-body">
        <div role={error ? "alert" : "status"}>
          <strong>{message}</strong>
          {!!details?.length && <ul>{details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        </div>
        {action}
      </div>
      <button type="button" className="notice-popup-close" aria-label={error ? "Zavřít chybu" : "Zavřít potvrzení"}
        onPointerDown={(event) => event.preventDefault()} onClick={onClose}>
        <ClubIcon name="close" />
      </button>
    </div>
  </Snackbar>;
}

export function SaveNoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const notify = useCallback<Notify>((message, action) => {
    setNotice((previous) => ({ id: (previous?.id ?? 0) + 1, message, action, open: true }));
  }, []);
  const dismiss = () => setNotice((current) => current && current.id === notice?.id ? { ...current, open: false } : current);
  const action = notice?.action;

  return <SaveNoticeContext.Provider value={notify}>
    {children}
    {notice && <NoticePopup key={notice.id} open={notice.open} message={notice.message} onClose={dismiss}
      autoHideDuration={action ? 8000 : 4000} action={action && (typeof action.href === "string" && action.href.startsWith("#")
        ? <a href={action.href} onClick={dismiss}>{action.label}</a>
        : <Link href={action.href} onClick={dismiss}>{action.label}</Link>)} />}
  </SaveNoticeContext.Provider>;
}

export function SessionNoticeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <SaveNoticeProvider key={user?.id}>{children}</SaveNoticeProvider>;
}

export function useSaveNotice(): Notify {
  const notify = useContext(SaveNoticeContext);
  if (!notify) throw new Error("SaveNoticeProvider is required");
  return notify;
}

export function ErrorNotice({ message, details, action, occurrence = message }: {
  message: string; details?: string[]; action?: ReactNode; occurrence?: unknown;
}) {
  const [dismissed, setDismissed] = useState<{ occurrence: unknown } | null>(null);
  return <NoticePopup error open={!dismissed || dismissed.occurrence !== occurrence} message={message} details={details}
    action={action} onClose={() => setDismissed({ occurrence })} />;
}
