"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClubIcon } from "../ClubIcon";
import { adminSections } from "./AdminNav";

export function AdminPageHeader({ title }: { title: string }) {
  const pathname = usePathname();
  const section = adminSections.find(({ href }) => pathname === href || pathname?.startsWith(href + "/"));
  return (
    <header className="admin-page-heading">
      <nav className="breadcrumb" aria-label="Umístění v administraci">
        <Link href="/admin">Administrace</Link>
        {section && <><ClubIcon name="chevron" />{pathname === section.href ?
          <span aria-current="page">{section.name}</span> : <Link href={section.href}>{section.name}</Link>}</>}
      </nav>
      <h1>{title}</h1>
    </header>
  );
}
