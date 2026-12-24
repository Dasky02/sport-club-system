import Image from "next/image";
import Link from "next/link";

export function SportError({ code }: { code: 403 | 404 | 500 }) {
  const title = { 403: "Na tuto stránku nemáte přístup.", 404: "Stránka tu není.", 500: "Hra je přerušená." }[code];
  const hint = { 403: "Zkontrolujte přihlášený účet. Pokud vám chybí přístup k týmu, obraťte se na správce klubu.",
    404: "Odkaz může být neplatný nebo už stránka není dostupná.", 500: "Zkuste stránku za chvíli načíst znovu." }[code];
  return <section className="sport-error">
    <Image src="/referee.webp" width={1536} height={1024} alt="" unoptimized />
    <div>
      <strong>Chyba {code}</strong>
      <h1>{title}</h1>
      <p>{hint}</p>
      <Link className="button" href={code === 403 ? "/dashboard" : "/"}>{code === 403 ? "Zpět na můj účet" : "Zpět na úvod"}</Link>
    </div>
  </section>;
}
