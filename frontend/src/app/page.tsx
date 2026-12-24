"use client";

import { redirect } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ClubGallery } from "@/components/ClubGallery";
import { HomeActions } from "@/components/HomeActions";
import { FeatureTour, TourLink } from "@/components/FeatureTour";

export default function HomePage() {
  const { user, initialized, loading, sessionError } = useAuth();
  if (!initialized || loading) return null;
  if (user && !sessionError) redirect("/dashboard");
  return <>
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <h1 id="welcome-title">Klubový portál</h1>
        <p>Tréninky, zápasy, zprávy i příspěvky na jednom místě pro celý sportovní klub.</p>
        <HomeActions />
        <TourLink />
      </div>
      <ClubGallery />
    </section>
    <FeatureTour />
  </>;
}
