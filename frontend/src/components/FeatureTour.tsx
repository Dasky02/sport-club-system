"use client";

import { ImageDialog } from "./ImageDialog";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ClubIcon } from "./ClubIcon";

const sections = [
  { id: "calendar", icon: "calendar", name: "Kalendář akcí",
    text: "Naplánujte trénink, zápas nebo klubovou akci. V měsíčním kalendáři si vyberte tým a typ akce.",
    alt: "Prosincové tréninky a zápasy s výběrem týmu nad kalendářem." },
  { id: "teams", icon: "team", name: "Týmy a soupisky",
    text: "Na soupisce otevřete spoluhráče. Uvidíte jeho členství, statistiky a výsledky za společný tým a můžete mu rovnou napsat.",
    alt: "Detail spoluhráče se statistikou startů v soutěžích a možností zahájit konverzaci." },
  { id: "family", icon: "person", name: "Rodiče a děti",
    text: "Potvrďte účast za každé dítě zvlášť. Na přehledu najdete i termín pro odpověď a poslední oznámení.",
    alt: "Přehled rodiče s možností odpovědět za dítě na nejbližší trénink." },
  { id: "lineup", icon: "field", name: "Nominace na zápas",
    text: "Připravte sestavu a zveřejněte ji týmu. Hráči uvidí, kdo je nominovaný a kdo čeká jako náhradník.",
    alt: "Hráčský pohled na odpovědi a zveřejněnou nominaci spoluhráčů." },
  { id: "replies", icon: "team", name: "Kdo přijde",
    text: "Před zápasem, tréninkem i klubovou akcí trenér vidí, kdo může dorazit, kdo se omluvil a kolik hráčů ještě neodpovědělo.",
    alt: "Barevný přehled odpovědí hráčů před ligovým utkáním." },
  { id: "attendance", icon: "check", name: "Docházka",
    text: "Zapisujte docházku přímo na tréninku. Souhrn ukáže pozdní příchody, absence i chybějící záznamy.",
    alt: "Souhrn skutečné docházky a odpovědí na trénink." },
  { id: "sports", icon: "settings", name: "Soutěže a ročníky",
    text: "Spravujte několik sportů v jednom klubu. Každému ročníku nastavte formát zápasů, bodování a přihlášené týmy.",
    alt: "Přehled fotbalových a basketbalových soutěží a jejich ročníků." },
  { id: "rules", icon: "check", name: "Pravidla ročníku",
    text: "Zkontrolujte bodování, pořadí při shodě i kontumace. Při zakládání dalšího ročníku můžete pravidla převzít a upravit.",
    alt: "Bodování za výhru, remízu a prohru vedle kritérií pořadí a kontumací." },
  { id: "standings", icon: "field", name: "Pořadí týmů",
    text: "Po potvrzení výsledku se přepočítá tabulka soutěže. Porovnejte body, skóre a výhry týmů v ročníku.",
    alt: "Soutěžní tabulka s pořadím týmů a výsledky zápasů." },
  { id: "fees", icon: "wallet", name: "Členské příspěvky",
    text: "Vystavte předpis, zaevidujte i částečnou platbu a vyfiltrujte příspěvky po splatnosti.",
    alt: "Klubové součty a přehled předpisů se zůstatky a filtrem po splatnosti." },
  { id: "payment", icon: "wallet", name: "Historie úhrad",
    text: "Kdy dorazila platba a kolik zbývá doplatit? V detailu příspěvku najdete přijaté částky i termín splatnosti.",
    alt: "Z příspěvku 1 000 Kč je zaplacena polovina. Pod zůstatkem je historie plateb." },
  { id: "chat", icon: "chat", name: "Týmové zprávy",
    text: "Domluvte s týmem čas srazu nebo dopravu na zápas. Pro menší skupinu založte vlastní konverzaci.",
    alt: "Domluva fotbalového týmu o dopravě na zápas a barvě dresů." },
  { id: "notices", icon: "bell", name: "Oznámení",
    text: "Z oznámení o nominaci nebo změně termínu přejdete rovnou na akci. Smazání můžete deset sekund vrátit přímo v řádku.",
    alt: "Seznam oznámení s označením nepřečtených položek a tlačítkem Vrátit zpět." },
  { id: "bulletin", icon: "bell", name: "Zpráva před přihlášením",
    text: "Dejte vědět o změně tréninku ještě před přihlášením. Správce si před zveřejněním prohlédne náhled.",
    alt: "Správce připravuje veřejné oznámení o přesunu tréninku do haly." },
] as const;

export function TourLink() {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return <a className="tour-link" href="#funkce" onClick={event => {
    const target = document.getElementById("funkce");
    if (!target || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    event.preventDefault();
    cancelAnimationFrame(frame.current);
    const start = window.scrollY;
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
    const end = Math.min(start + target.getBoundingClientRect().top - margin,
      document.documentElement.scrollHeight - window.innerHeight);
    const started = performance.now();
    let last = start;
    function scroll(now: number) {
      // Let wheel, touch and keyboard scrolling take over immediately.
      if (Math.abs(window.scrollY - last) > 1) return;
      const progress = Math.min(1, Math.max(0, (now - started) / 850));
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      window.scrollTo({ top: start + (end - start) * eased, behavior: "instant" });
      last = window.scrollY;
      if (progress < 1) frame.current = requestAnimationFrame(scroll);
      else {
        if (location.hash !== "#funkce") history.pushState(null, "", "#funkce");
        target?.focus({ preventScroll: true });
      }
    }
    frame.current = requestAnimationFrame(scroll);
  }}>Prozkoumat funkce <ClubIcon name="chevronDown" /></a>;
}

export function FeatureTour() {
  const [index, select] = useState(0);
  const menu = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  function step(direction: number) {
    select(value => (value + direction + sections.length) % sections.length);
  }

  useEffect(() => {
    const strip = menu.current;
    const active = strip?.children[index] as HTMLElement | undefined;
    if (!strip || !active) return;
    strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [index]);

  const dialog = useRef<HTMLDialogElement>(null);
  const tour = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const rotating = playing && visible && !expanded;
  const screen = useRef<HTMLElement>(null);

  useEffect(() => {
    const figure = screen.current;
    if (!figure) return;
    let distance = 0, last = 0, moved = false;
    function scroll(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) return;
      const horizontal = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      if (!horizontal || (!event.shiftKey && Math.abs(horizontal) <= Math.abs(event.deltaY))) return;
      event.preventDefault();
      if (event.timeStamp - last > 180) { distance = 0; moved = false; }
      last = event.timeStamp;
      if (moved) return;
      distance += horizontal * (event.deltaMode === 1 ? 16 : 1);
      if (Math.abs(distance) < 40) return;
      moved = true;
      setPlaying(false);
      const direction = Math.sign(distance);
      select(value => (value + direction + sections.length) % sections.length);
    }
    figure.addEventListener("wheel", scroll, { passive: false });
    return () => figure.removeEventListener("wheel", scroll);
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setPlaying(!motion.matches);
    let inView = false;
    const updateVisibility = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.4;
      updateVisibility();
    }, { threshold: 0.4 });
    observer.observe(tour.current!);
    updateMotion();
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => select((index + 1) % sections.length), 10_000);
    return () => window.clearTimeout(timer);
  }, [rotating, index]);

  function enlarge() {
    dialog.current?.showModal();
    setExpanded(true);
  }

  const current = sections[index];
  const src = `/tour/${current.id}.webp`;
  return <section ref={tour} id="funkce" tabIndex={-1} className="tour" aria-labelledby="tour-title"
    onKeyDown={event => {
      if (expanded || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }
    }}>
    <div className="tour-heading">
      <h2 id="tour-title">Funkce portálu</h2>
      <div className="tour-controls">
        <span>{index + 1} / {sections.length}</span>
        <button type="button" aria-label="Předchozí ukázka" onClick={() => step(-1)}><ClubIcon name="back" /></button>
        <button type="button" onClick={() => setPlaying(!playing)}
        aria-label={playing ? "Pozastavit střídání funkcí" : "Spustit střídání funkcí"}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d={playing ? "M3 2h3v12H3zM10 2h3v12h-3z" : "M4 2v12l10-6z"} />
        </svg>
        </button>
        <button type="button" aria-label="Další ukázka" onClick={() => step(1)}><ClubIcon name="chevron" /></button>
      </div>
    </div>
    <p className="tour-instructions">Listujte šipkami, tahem prstu nebo vodorovným posunem na touchpadu.</p>
    <div className="tour-layout">
      <div ref={menu} className="tour-menu" role="group" aria-label="Vybrat funkci">
        {sections.map(({ id, name, icon }, i) => <button key={id} type="button" aria-pressed={i === index}
          onClick={() => select(i)}><ClubIcon name={icon} />{name}</button>)}
      </div>
      <figure ref={screen} className="tour-screen" aria-live={rotating ? "off" : "polite"}
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchEnd={event => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const dx = event.changedTouches[0].clientX - start.x;
          const dy = event.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) { setPlaying(false); step(dx < 0 ? 1 : -1); }
        }}>
        <button type="button" aria-label={`Zvětšit ukázku: ${current.name}`} onClick={enlarge}>
          {sections.map(({ id, alt }, i) => <Image key={id} src={`/tour/${id}.webp`} unoptimized
            alt={alt} aria-hidden={i !== index}
            style={{ transform: `translateX(${i === index ? 0 : (i - index + sections.length) % sections.length > sections.length / 2 ? -100 : 100}%)` }} width={1280} height={824} />)}
        </button>
        <figcaption><span key={current.id}><strong>{current.name}</strong> · {current.text}</span>
          <button type="button" onClick={enlarge}><ClubIcon name="search" /> Zvětšit</button>
        </figcaption>
      </figure>
    </div>
    <ImageDialog dialog={dialog} title={current.name} src={src} alt={current.alt} onClose={() => setExpanded(false)} />
  </section>;
}
