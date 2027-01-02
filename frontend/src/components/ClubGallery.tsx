"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const photos = [
  ["team", "Fotbalistky před zápasem"],
  ["basketball", "Basketbalový míč v hale"],
  ["training", "Trénink na fotbalovém hřišti"],
];

export function ClubGallery({ login = false }: { login?: boolean }) {
  const first = login ? 1 : 0;
  const [active, setActive] = useState(first);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = window.matchMedia("(min-width: 761px)");
    const motion = () => setPlaying(!reduced.matches);
    const visibility = () => setVisible(!document.hidden && (!login || desktop.matches));
    motion();
    visibility();
    reduced.addEventListener("change", motion);
    desktop.addEventListener("change", visibility);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      reduced.removeEventListener("change", motion);
      desktop.removeEventListener("change", visibility);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [login]);

  useEffect(() => {
    if (!playing || !visible || hover) return;
    const timer = window.setInterval(() => setActive((i) => (i + 1) % photos.length), 8000);
    return () => window.clearInterval(timer);
  }, [playing, visible, hover]);

  const controls = <div className="gallery-controls"
    role="group" aria-label="Výběr fotografie"
    onFocus={(event) => { if (event.target.matches(":focus-visible")) setPlaying(false); }}>
      <button type="button" aria-label={playing ? "Pozastavit střídání fotek" : "Spustit střídání fotek"}
        onClick={() => setPlaying(!playing)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d={playing ? "M3 2h3v12H3zM10 2h3v12h-3z" : "M4 2v12l10-6z"} />
        </svg>
      </button>
      {photos.map(([file, label], index) => <button key={file} type="button" aria-label={label}
        aria-pressed={index === active} onClick={() => { setActive(index); setPlaying(false); }} />)}
    </div>;

  const images = photos.map(([file, label], index) => <Image key={file} src={`/club-${file}.webp`}
    alt={label} aria-hidden={active !== index} fill preload={!login && index === first}
    sizes={login ? "(max-width: 760px) 0px, 30vw" : "(max-width: 760px) 100vw, 56vw"} />);

  return <section className={login ? "login-photo club-gallery" : "welcome-photo club-gallery"}
    aria-label="Fotografie z klubového života"
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
    {images}
    {controls}
  </section>;
}
