"use client";

import { useEffect, useEffectEvent } from "react";

type Inbox = "messages" | "notifications";

export function refreshBadge(inbox: Inbox) {
  window.dispatchEvent(new Event("club:read:" + inbox));
}

// Stop background traffic in hidden or idle tabs so polling cannot keep a session alive forever.
export function useInboxRefresh(refresh: () => void, badge?: Inbox) {
  const update = useEffectEvent(refresh);
  useEffect(() => {
    let lastActivity = Date.now();
    const active = () => Date.now() - lastActivity < 45_000;
    function tick() {
      if (!document.hidden && active()) update();
    }
    function resume() {
      if (!active()) tickAfterActivity();
      else lastActivity = Date.now();
    }
    function tickAfterActivity() {
      lastActivity = Date.now();
      tick();
    }
    const timer = window.setInterval(tick, 12_000);
    document.addEventListener("visibilitychange", tickAfterActivity);
    window.addEventListener("focus", tickAfterActivity);
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    window.addEventListener("scroll", resume, true);
    if (badge) window.addEventListener("club:read:" + badge, tickAfterActivity);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tickAfterActivity);
      window.removeEventListener("focus", tickAfterActivity);
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      window.removeEventListener("scroll", resume, true);
      if (badge) window.removeEventListener("club:read:" + badge, tickAfterActivity);
    };
  }, [badge]);
}
