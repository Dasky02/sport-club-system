"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ClubIcon } from "../ClubIcon";
import { adminSections } from "./AdminNav";

export function AdminPageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const pathname = usePathname();
  const section = adminSections.find(({ href }) => pathname === href || pathname?.startsWith(href + "/"));
  return (
    <header className="admin-page-heading">
      <nav className="breadcrumb" aria-label="Umístění v administraci">
        <Link href="/admin">Administrace</Link>
        {section && pathname !== section.href && <><ClubIcon name="chevron" /><Link href={section.href}>{section.name}</Link></>}
      </nav>
      <div><h1>{title}</h1>{subtitle && <p className="subtle">{subtitle}</p>}</div>
      {action}
    </header>
  );
}
