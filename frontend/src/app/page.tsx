import { ClubGallery } from "@/components/ClubGallery";
import { ClubIcon } from "@/components/ClubIcon";
import { HomeActions } from "@/components/HomeActions";
import { FeatureTour } from "@/components/FeatureTour";

export default function HomePage() {
  return <>
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <h1 id="welcome-title">Klubový portál</h1>
        <p>Tréninky, zápasy, zprávy i příspěvky na jednom místě pro celý sportovní klub.</p>
        <HomeActions />
        <a className="tour-link" href="#funkce">Prozkoumat funkce <ClubIcon name="chevronDown" /></a>
      </div>
      <ClubGallery />
    </section>
    <FeatureTour />
  </>;
}
