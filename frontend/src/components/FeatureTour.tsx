"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ClubIcon } from "./ClubIcon";

const sections = [
  { id: "calendar", icon: "calendar", name: "Kalendář akcí",
    text: "Naplánujte tréninky i zápasy. V měsíčním kalendáři si vyberte tým a typ akce.",
    alt: "Prosincové tréninky a zápasy s výběrem týmu nad kalendářem." },
  { id: "teams", icon: "team", name: "Týmy a soupisky",
    text: "Otevřete soupisku pro danou sezónu. U každého hráče najdete období členství a odkaz na jeho profil.",
    alt: "Soupiska fotbalového týmu Orion U15 s daty začátku členství." },
  { id: "family", icon: "person", name: "Rodiče a děti",
    text: "Potvrďte účast za každé dítě zvlášť. Na přehledu najdete i termín pro odpověď a poslední oznámení.",
    alt: "Rodič může odpovědět za dvě děti u stejného utkání." },
  { id: "lineup", icon: "field", name: "Nominace na zápas",
    text: "Připravte sestavu a zveřejněte ji týmu. Hráči uvidí, kdo je nominovaný a kdo čeká jako náhradník.",
    alt: "Zveřejněná nominace s jedenácti hráči a jedním náhradníkem." },
  { id: "attendance", icon: "check", name: "Docházka",
    text: "Zapisujte docházku přímo na tréninku. Souhrn ukáže pozdní příchody, absence i chybějící záznamy.",
    alt: "Souhrn tréninku se čtrnácti včasnými příchody a tabulkou účastníků." },
  { id: "sports", icon: "settings", name: "Soutěže a ročníky",
    text: "Spravujte několik sportů v jednom klubu. Každému ročníku nastavte formát zápasů, bodování a přihlášené týmy.",
    alt: "Přehled fotbalových a basketbalových soutěží a jejich ročníků." },
  { id: "fees", icon: "wallet", name: "Členské příspěvky",
    text: "Vystavte předpis, zaevidujte i částečnou platbu a vyfiltrujte příspěvky po splatnosti.",
    alt: "Klubové součty a přehled předpisů se zůstatky a filtrem po splatnosti." },
  { id: "chat", icon: "chat", name: "Týmové zprávy",
    text: "Domluvte s týmem čas srazu nebo dopravu na zápas. Pro menší skupinu založte vlastní konverzaci.",
    alt: "Konverzace fotbalového týmu o organizaci tréninku." },
] as const;

export function FeatureTour() {
  const [index, select] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = sections[index];
  const src = `/tour/${current.id}.webp`;
  return <section id="funkce" className="tour" aria-labelledby="tour-title">
    <h2 id="tour-title">Funkce portálu</h2>
    <div className="tour-layout">
      <div className="tour-menu" role="group" aria-label="Vybrat funkci">
        {sections.map(({ id, name, icon }, i) => <button key={id} type="button" aria-pressed={i === index}
          onClick={() => select(i)}><ClubIcon name={icon} />{name}<ClubIcon name="chevron" /></button>)}
      </div>
      <select className="tour-select" value={index} aria-label="Vybrat funkci" onChange={e => select(Number(e.target.value))}>
        {sections.map(({ id, name }, i) => <option key={id} value={i}>{name}</option>)}
      </select>
      <figure className="tour-screen" aria-live="polite">
        <button type="button" aria-label={`Zvětšit ukázku: ${current.name}`} onClick={() => dialog.current?.showModal()}>
          <Image key={src} src={src} unoptimized alt={current.alt} width={1280} height={824} />
        </button>
        <figcaption>{current.text}
          <button type="button" onClick={() => dialog.current?.showModal()}><ClubIcon name="search" /> Zvětšit</button>
        </figcaption>
      </figure>
    </div>
    <dialog ref={dialog} className="tour-dialog" aria-label={current.name}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <header><strong>{current.name}</strong><button type="button" aria-label="Zavřít ukázku"
        onClick={() => dialog.current?.close()}><ClubIcon name="close" /></button></header>
      <div><Image src={src} alt={current.alt} unoptimized width={1280} height={824} /></div>
    </dialog>
  </section>;
}
