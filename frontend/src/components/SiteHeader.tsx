"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { getUnreadMessages } from "@/api/conversations";
import { getUnreadCount } from "@/api/events";
import { useResource } from "./club/Resource";
import { LogoutButton } from "./LogoutButton";
import { useInboxRefresh } from "./useInboxRefresh";
import { ClubIcon, type ClubIconName } from "./ClubIcon";
import { AdminNav } from "./club/AdminNav";

type NavItem = { href: string; label: string; icon: ClubIconName; related?: string };

function InboxBadge({ inbox }: { inbox: "messages" | "notifications" }) {
  const { user } = useAuth();
  const { resource, reload } = useResource(inbox === "messages" ? getUnreadMessages : getUnreadCount, user?.id, true);
  useInboxRefresh(reload, inbox);
  if (resource.state !== "ready" || !resource.data) return null;
  return <span className="unread-badge" role="img" aria-label={"Nepřečteno " + resource.data}>{resource.data}</span>;
}

function WorkspaceNav({ pathname }: { pathname: string }) {
  const { user, context } = useAuth();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const complete = user?.profileState === "COMPLETE";
  const capabilities = context?.capabilities ?? [];
  const items: NavItem[] = [{ href: "/dashboard", label: "Přehled", icon: "home" }];
  const inbox: NavItem[] = [];

  if (complete) {
    items.push({ href: "/calendar", label: "Kalendář", icon: "calendar", related: "/events/" });
    inbox.push(
      { href: "/notifications", label: "Oznámení", icon: "bell" },
      { href: "/messages", label: "Zprávy", icon: "chat", related: "/messages/" },
    );
    if (context?.teamContexts.length || capabilities.includes("MANAGE_TEAMS")) {
      items.push({ href: "/teams", label: "Týmy", icon: "team", related: "/players/" });
    }
    if (user.accountType === "STANDARD") {
      items.push({ href: "/fees", label: "Příspěvky", icon: "wallet" });
    }
    if (user.accountType === "STANDARD" && context?.children.length) {
      items.push({ href: "/my-children", label: "Moje děti", icon: "team" });
    }
    if (capabilities.includes("MANAGE_CLUB")) {
      items.push({ href: "/admin", label: "Administrace", icon: "settings" });
    }
  }
  const playerHref = complete && context?.ownPlayerId ? `/players/${encodeURIComponent(context.ownPlayerId)}` : undefined;
  const inAdministration = complete && capabilities.includes("MANAGE_CLUB") && pathname.startsWith("/admin/");

  function navLink({ href, label, icon, related }: NavItem) {
    const active = pathname === href || pathname.startsWith(href + "/") ||
      (related && pathname.startsWith(related) && pathname !== playerHref);
    return <Link key={href} href={href} aria-current={active ? (pathname === href ? "page" : "location") : undefined}>
      <ClubIcon name={icon} /> <span>{label}</span>
      {href === "/messages" && <InboxBadge inbox="messages" />}
      {href === "/notifications" && <InboxBadge inbox="notifications" />}
    </Link>;
  }

  return (
    <header className="site-header site-header--app" onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <div className="site-header-bar">
        <Brand href="/dashboard" />
        <div className="workspace-mobile-actions">
          <LogoutButton />
          <button ref={toggle} type="button" className="menu-toggle" aria-label="Menu" aria-expanded={open} aria-controls="workspace-navigation"
            onClick={() => setOpen((value) => !value)}>
            <ClubIcon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>
      <div className="workspace-navigation" id="workspace-navigation" data-open={open}>
        {inAdministration ? <AdminNav /> : <nav aria-label="Hlavní navigace" className="workspace-links">
          <div className="workspace-link-group">{items.map(navLink)}</div>
          {inbox.length > 0 && <div className="workspace-link-group workspace-inbox">{inbox.map(navLink)}</div>}
        </nav>}
        <nav className="workspace-account" aria-label="Účet">
          {navLink({ href: "/help", label: "Nápověda", icon: "help" })}
          {playerHref && navLink({ href: playerHref, label: "Profil a členství", icon: "field" })}
          <div className="workspace-account-row">
            <Link href="/profile" className="workspace-user" aria-current={pathname === "/profile" ? "page" : undefined}>
              <ClubIcon name="person" />
              <span><strong>{user?.username}</strong><small>Osobní údaje</small></span>
            </Link>
            <div className="workspace-desktop-logout"><LogoutButton /></div>
          </div>
        </nav>
      </div>
    </header>
  );
}

function Brand({ href }: { href: string }) {
  return (
    <Link href={href} className="brand" translate="no">
      <span className="brand-mark" aria-hidden="true"><ClubIcon name="field" /></span>
      <span>Sport Club <strong>System</strong></span>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user, initialized, loading, sessionError } = useAuth();
  if (initialized && user && !loading && !sessionError) {
    return <WorkspaceNav key={user.id + pathname} pathname={pathname} />;
  }

  return (
    <header className="site-header site-header--public">
      <Brand href="/" />
      <nav aria-label="Hlavní navigace">
        <Link href="/register" aria-current={pathname === "/register" ? "page" : undefined}>Registrace</Link>
        <Link href="/help" aria-current={pathname === "/help" ? "page" : undefined}>Nápověda</Link>
        <Link className="button button-small" href="/login" aria-current={pathname === "/login" ? "page" : undefined}>Přihlásit se</Link>
      </nav>
    </header>
  );
}
