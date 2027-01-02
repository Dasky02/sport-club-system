import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { AuthProvider } from "@/context/AuthContext";
import { SiteHeader } from "@/components/SiteHeader";
import { SessionNoticeProvider } from "@/components/SaveNotice";
import "@fontsource-variable/inter";
import "./globals.css";
import "./club.css";
import "./events.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: { default: "Sport Club System", template: "%s | Sport Club System" },
  description: "Kalendář, soupisky, oznámení a správa sportovního klubu.",
  icons: { icon: "/club-mark.svg" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="cs">
      <body>
        <AuthProvider>
          <SessionNoticeProvider>
            <a className="skip-link" href="#main">Přejít na obsah</a>
            <SiteHeader />
            <main id="main" className="page-shell" tabIndex={-1}>{children}</main>
            <footer className="site-privacy">
              <Link href="/privacy-policy">Ochrana osobních údajů</Link>
            </footer>
          </SessionNoticeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
