import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Nápověda" };

const chapters = [
  ["ucet", "Běžný uživatel"],
  ["spravce", "Administrátor"],
  ["trener", "Trenér"],
  ["hrac", "Hráč"],
  ["rodic", "Rodič nebo zákonný zástupce"],
  ["dite", "Dítě s vlastním účtem"],
  ["potize", "Nejčastější potíže"],
] as const;

export default function HelpPage() {
  return <section className="club-page help-page">
    <header>
      <h1>Nápověda</h1>
      <p className="lead">Jeden účet může patřit hráči, trenérovi i rodiči zároveň. Otevřete všechny kapitoly, které se vás týkají.</p>
    </header>
    <div className="help-layout">
      <nav className="detail-card help-contents" aria-label="Obsah nápovědy">
        <h2>Obsah</h2>
        <ul>{chapters.map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
      </nav>
      <div className="club-stack">
        <section className="detail-card help-chapter" id="ucet" aria-labelledby="help-account">
          <h2 id="help-account">Běžný uživatel</h2>
          <ol>
            <li>Na stránce <Link href="/register">Registrace</Link> vyplňte jméno pro přihlášení a heslo dvakrát. Zvolte <strong>Vytvořit účet</strong> a pak se <Link href="/login">přihlaste</Link>.</li>
            <li>V <Link href="/profile">Osobních údajích</Link> vyplňte jméno a příjmení a zvolte <strong>Uložit osobní údaje</strong>. Datum narození, e-mail a telefon jsou při tomto kroku nepovinné.</li>
            <li>Pokud vás klub už eviduje jako hráče, trenéra nebo rodiče, požádejte před vyplněním profilu o spojení s evidencí tlačítkem <strong>Požádat o propojení účtu</strong>. Žádost ověřuje správce. Stav zkontrolujete tlačítkem <strong>Obnovit stav žádosti</strong>. Po schválení se znovu přihlaste.</li>
            <li>Poslední oznámení uvidíte v <Link href="/dashboard">Přehledu</Link>. Odkaz <strong>Všechna oznámení</strong> otevře celou schránku. Tlačítko <strong>Odhlásit se</strong> najdete v Přehledu a dole v Osobních údajích.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="spravce" aria-labelledby="help-admin">
          <h2 id="help-admin">Administrátor</h2>
          <ol>
            <li>Při prvním nastavení se přihlaste běžným účtem s hotovým profilem. V <Link href="/setup">Nastavení klubu</Link> zadejte instalační token od provozovatele a použijte <strong>Převzít správu klubu</strong>.</li>
            <li>V <Link href="/admin/players">Hráči a osoby</Link> evidujte osoby a hráče. V <Link href="/admin/accounts">Přístupových účtech</Link> založte účet ověřené osobě, propojte existující účet nebo vyřiďte žádost. Kliknutím na uživatelské jméno otevřete správu jeho role, typu, přístupu a obnovy hesla.</li>
            <li>V <Link href="/admin/teams">Týmy a členství</Link> otevřete klubový tým v příslušné sezóně. Přidejte hráče nebo trenéra a uveďte začátek a případný konec přiřazení. Trenérovi se tým zpřístupní po začátku jeho přiřazení.</li>
            <li>U hráče otevřete <strong>Zástupci</strong> a zvolte <strong>Schválit rodiče</strong>. Dětský účet založte na osobě hráče. Po schválení rodiče s povoleným běžným účtem otevřete dětský účet a použijte <strong>Aktivovat dětský účet</strong>.</li>
            <li>V <Link href="/admin">Administraci</Link> najdete sporty, sezóny, formáty zápasu, soutěže a ročníky, definice statistik a členské příspěvky. Před archivací sezóny dořešte akce, na které odkáže potvrzovací panel.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="trener" aria-labelledby="help-coach">
          <h2 id="help-coach">Trenér</h2>
          <ol>
            <li>V <Link href="/teams">Týmech</Link> vyberte svěřený tým a zvolte <strong>Zobrazit soupisku</strong>. Správce klubu může opravit chybný tým nebo interval trenérského přiřazení.</li>
            <li>V <Link href="/calendar">Kalendáři</Link> použijte <strong>Vytvořit akci</strong>, vyberte tým a termín, uložte koncept a klikněte na <strong>Zveřejnit akci</strong>. U více klubových týmů potřebujete oprávnění ke všem zúčastněným týmům.</li>
            <li>V tabulce <strong>Účastníci</strong> otevřete jméno hráče nebo buňku nominace, uložte návrh a použijte <strong>Zveřejnit nominaci</strong>. Před tréninkem uvidíte odpovědi v Přehledu a v detailu tréninku.</li>
            <li>Po začátku akce otevřete u hráče <strong>Docházku</strong> a u zápasu zaznamenejte také nastoupení. Po skončení zápasu zapište skóre v části <strong>Výsledek zápasu</strong>. Zvolte <strong>Uložit návrh</strong> a následně <strong>Potvrdit výsledek</strong>. Výsledek se promítne do pořadí a statistik.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="hrac" aria-labelledby="help-player">
          <h2 id="help-player">Hráč</h2>
          <ol>
            <li>V nabídce účtu otevřete <strong>Profil a členství</strong>. V historii lze hledat tým nebo sezónu. Totéž členství najdete na aktuální soupisce v <Link href="/teams">Týmech</Link>.</li>
            <li>V <Link href="/calendar">Kalendáři</Link> otevřete trénink či zápas. Ve svém řádku otevřete <strong>Dostupnost</strong>, vyberte odpověď, případně přidejte poznámku a zvolte <strong>Uložit dostupnost</strong>. Odpověď můžete měnit do uzávěrky.</li>
            <li>V detailu zápasu uvidíte zveřejněnou nominaci a potvrzený výsledek. Souhrn sportovních statistik najdete v profilu hráče, kde můžete vybrat sezónu.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="rodic" aria-labelledby="help-guardian">
          <h2 id="help-guardian">Rodič nebo zákonný zástupce</h2>
          <ol>
            <li>Použijte vlastní běžný účet a v navigaci otevřete <Link href="/my-children">Moje děti</Link>. Přístup vzniká po ověření vztahu správcem klubu.</li>
            <li>U dítěte zvolte <strong>Profil dítěte</strong>. Zobrazí se jeho historie členství a odkaz <strong>Příspěvky dítěte</strong>. Aktuální soupisky najdete v <Link href="/teams">Týmech</Link>.</li>
            <li>V <Link href="/calendar">Kalendáři</Link> otevřete akci a v řádku dítěte vyplňte <strong>Dostupnost</strong> do uzávěrky. V detailu se zobrazí zveřejněná nominace a evidence docházky.</li>
            <li>Pokud dítě v nabídce chybí, požádejte správce klubu o ověření rodičovské vazby ke správnému účtu. Dítě může být evidované i bez vlastního přihlášení.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="dite" aria-labelledby="help-child">
          <h2 id="help-child">Dítě s vlastním účtem</h2>
          <ol>
            <li><Link href="/login">Přihlas se</Link> jménem a heslem, které ti předal rodič.</li>
            <li>Otevři <Link href="/calendar">Kalendář</Link> a vyber svůj trénink. U svého jména vyber, jestli můžeš přijít. Pak klikni na <strong>Uložit dostupnost</strong>.</li>
            <li>Své týmy najdeš v <Link href="/teams">Týmech</Link>. Zprávy o trénincích a zápasech najdeš v <Link href="/notifications">Oznámeních</Link>.</li>
            <li>Pokud se nemůžeš přihlásit nebo trénink nevidíš, popros rodiče nebo trenéra o pomoc.</li>
          </ol>
        </section>
        <section className="detail-card help-chapter" id="potize" aria-labelledby="help-issues">
          <h2 id="help-issues">Nejčastější potíže</h2>
          <details><summary>Chybí mi tým nebo hráčský profil</summary><p>Správce ověří propojení účtu s klubovou osobou a platnost členství nebo trenérského přiřazení. Historický tým můžete najít v historii členství.</p></details>
          <details><summary>Chybí mi dítě v nabídce Moje děti</summary><p>Ověřte, že používáte vlastní běžný účet. Požádejte správce o kontrolu schválení vazby mezi vaší evidovanou osobou a dítětem.</p></details>
          <details><summary>Nevidím tlačítko, které návod zmiňuje</summary><p>Zkontrolujte, že máte dokončený profil a oprávnění k danému týmu, akci nebo správní oblasti. Archivovaná sezóna nebo prošlá uzávěrka může omezit úpravy.</p></details>
          <details><summary>Ztratilo se přihlášení nebo si nepamatuji heslo</summary><p><Link href="/login">Přihlaste se znovu</Link>. Pokud heslo neznáte, kontaktujte správce klubu kvůli ověření a obnově přístupu.</p></details>
        </section>
      </div>
    </div>
  </section>;
}
