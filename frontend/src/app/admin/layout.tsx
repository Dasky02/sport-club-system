"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { AdminTableScope } from "@/components/club/tableView";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/club/AdminNav";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  return <AdminTableScope.Provider value={user?.role === "ADMIN" ? `${user.id}:${pathname}` : null}>
    <AdminNav />
    {children}
  </AdminTableScope.Provider>;
}
