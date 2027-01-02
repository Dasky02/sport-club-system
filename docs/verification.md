# Ověření projektu

## 2. 1. 2027 — Obnova hesla a lokální HTTPS přes Caddy (#110)

Na Windows v Docker Desktopu vznikla z lokálního klonu bdddeab s opravou klienta z f3afe4d oddělená instalace s PostgreSQL, oddělenými rolemi a produkčním Caddyfile. Při prvním startu prošla kontrola přes unixový socket před otevřením TCP a služba roles odmítla spojení. Opakování uspělo. S kontrolou TCP z d8aab0d a stejnými obrazy prošel i nový start nad prázdnými svazky na první pokus. U obou sestav prošla kontrola názvu localhost a řetězce TLS přes exportovanou autoritu v Pythonu. Health endpoint vrátil UP. Docker publikoval pouze HTTPS proxy na IPv4 loopbacku. Obě dočasné sestavy byly ukončeny bez odstranění svazků.

Prošlo 5 testů accounts.test.ts, typecheck, cílený ESLint a dva desktopové scénáře Playwright v Chromiu. integrated-workflows.spec.ts ověřil po HTTP 204 opětovné otevření účtu, odmítnutí staré relace a přihlášení novým heslem. frontend-release.spec.ts s minutovou relací ověřil CSRF, bezpečnostní hlavičky, CSP nonce, cookies, odhlášení mezi kartami, přepnutí účtu, omezení přístupu a vypršení relace. Playwright měl pro lokální autoritu zapnuté ignoreHTTPSErrors. Důvěra Windows se neměnila.

Samostatné HTTPS demo s daty z DemoExport (75 účtů, 120 událostí) po výměně frontendu prošlo kontrolou přihlášení, odmítnutí požadavku bez CSRF, odhlášení a následného HTTP 401. Veřejná DNS, vydání a obnova veřejného certifikátu, přístup z internetu a publikované obrazy z GHCR nebyly ověřeny.

## 27. 12. 2026 — Potvrzení při doplnění profilu

Prošlo 66 cílených backendových testů, 42 frontendových testů, typecheck a sestavení obou obrazů. Na lokálním demu Chromium ověřilo odstranění úvodu zásad a odkazu z registračního formuláře. Vlastní profil vyžadoval zaškrtnutí, odkaz měl cíl nové karty a test ponechal účet nedokončený. API test ověřil odmítnutí chybějícího i záporného potvrzení a zápis potvrzení do auditu při uložení.

## 27. 12. 2026 — Rozšířené zásady a navigace

Prošlo 13 testů components.test.tsx, cílený ESLint stránky a komponentového testu a sestavení obou Docker obrazů. Na lokálním demu s reálným API prošel nový scénář auth.spec.ts na desktopu i mobilu. Host otevřel zásady z patičky registrace, přešel z obsahu na postup podání žádosti a ověřil odkaz na ÚOOÚ i šířku dokumentu. Ověření se týká funkčnosti stránky, nikoli právního souladu konkrétního klubu.

## 27. 12. 2026 — Veřejná stránka ochrany osobních údajů

Prošlo 37 testů Vitest v components.test.tsx, Help.test.tsx a p3.test.tsx, typecheck a ESLint změněných komponent. Test s náhradou odpovědi API ověřil přístup hosta po výpadku, opakované načtení zásad a odkaz z registrace. Prohlížeč proti živému backendu se pro tuto změnu netestoval.

## 27. 12. 2026 — R02, R07, R11 a T12, rotace a obnova ze záloh

Pracovní větev `feat/security-gdpr-hardening` nad `bde75ea`. Prošel příkaz `python scripts/check_recovery.py`. V izolované sestavě A proběhla rotace z V1 na V2 a ověření zápisů i čtení po restartu. Po odstranění zdrojových svazků byly do sestavy B obnoveny dva nezávisle šifrované archivy GnuPG. Porovnání všech řádků tabulek schématu public včetně docházky, úhrad, vazeb a šifrovaných hodnot bylo shodné. Přes API prošlo přihlášení správce, rodiče i dítěte, čtení kontaktů a konverzací, kontrola zůstatku rodičem, odmítnutí financí dítěti a nový zápis V2 s restartem. Ověřena vybraná oprávnění club_app.

Čtyři pokusy nad dočasnými kopiemi klíčů potvrdily odmítnutí startu při chybějícím či nesprávném klíči zpráv V1 i V2. Samostatně prošly překážky minimalizace u účtu, hráčského profilu, rodičovské vazby a finančního předpisu i zkušební režim, opakování a jediný auditní zápis u volné osoby. Ověřeno odstranění kontejnerů, svazků, sítí a dočasného obrazu po úspěchu i po samostatně vyvolané výjimce se dvěma běžícími testovacími databázemi.

Obě sestavy běžely postupně na stejném Docker hostiteli, bez provozních dat. Test používá HTTP na loopbacku, skutečné PostgreSQL a backend. Obnovuje dump se zachováním vlastníků. Nepokrývá fyzický přesun na jiný server, produkční klíče, koncové uživatelské rozhraní ani úplnou anonymizaci propojených osob.

## 27. 12. 2026 — R02, R11 a T12, ochrana kontaktů a provoz

Pracovní větev `feat/security-gdpr-hardening` nad `bde75ea`. Lokální Maven verify offline na JDK 21 s cílem Java 17 a odděleným domovským adresářem testů prošel s 237 testy. Testcontainers ověřily i přechod ze starší historie přes V25. Jednotkový test pokryl výměnu verze a nedostupný klíč. Prošel lint, typecheck a sestavení Docker obrazů včetně backendu na Java 17. Tři časové limity při souběhu kontrol se při opakování Vitestu s jedním workerem neopakovaly, prošlo 164 testů.

V izolovaném projektu Compose s oddělenými rolemi a lokální HTTPS proxy na portu 18443 prošla kontrola certifikátu proti exportované CA bez instalace důvěry do Windows. Ověření rolí potvrdilo zákaz CREATE ve schématu public, DELETE nad messages a UPDATE historie Flyway pro club_app, povolený INSERT zpráv a vypnutý superuser. Po změně načítání nápovědy prošlo přes HTTPS všech 16 testů auth.spec.ts na desktopu a mobilu i desktopové scénáře conversations.spec.ts a frontend-release.spec.ts včetně stažení profilového JSON, změny účtu a vypršení relace. Testovací klient prohlížeče používal konkrétní SPKI a Node lokální CA. Dřívější pokusy překročily časový limit načtení nápovědy.

Na syntetických datech proběhla příprava klíčů verze 2 a šifrovaná záloha se dvěma dočasnými příjemci GnuPG. Obnova do prázdné oddělené DB zachovala 24 šifrovaných zpráv a dvě šifrované e-mailové adresy. Archiv klíčů šel dešifrovat a obsahoval osm souborů pro dvě verze. Na oddělené kopii prošel rollback i potvrzená minimalizace nepropojené testovací osoby. Žádné zásahy do běžné klubové DB. Celá sada E2E, obnova celé instalace na novém hostiteli, veřejné TLS a skutečná retenční politika provozovatele nejsou tímto ověřené.

## 24. 12. 2026 — Profil spoluhráče, souhrny akcí a prohlídka portálu

Pracovní změny nad `dae38c1`. Prošlo 50 testů EventsTests, TeamsAndMembershipsTests a ConversationTests s PostgreSQL, 159 testů Vitest, typecheck, lint, sestavení obou obrazů a 6 cílených testů Playwright nad prohlídkou na desktopu a mobilu. Zahrnují zvětšení, šipky, dotyková gesta, automatické střídání a načtení obrázků. Celý backend ani celá sada E2E neběžely.

V místním demu ověřeno přihlášení šesti účtů, předvyplněná soutěž a přímé zadání bodů bez uložení ročníku, zobrazení nápovědy, výkon spoluhráče včetně šířky 390 px, trenérský přehled odpovědí a tlačítka oznámení. Nové snímky pocházejí ze samostatné kopie fiktivních dat. Beze změny schématu.

## 24. 12. 2026 — Návrat do tabulek a vysvětlivky v administraci

Na pracovních změnách nad `3c0f488` prošel frontendový lint, typecheck a sestavení v Dockeru. Vitest dokončil 157 ze 158 testů úspěšně. Nový test duplicitního ročníku při načítání a následně v celkovém limitu 5 s vypršel. Po sjednocení limitů s ostatními testy formuláře prošlo všech 10 testů v competitions.test.tsx včetně zachování rozepsané kontumace. Celá sada potom znovu neběžela.

Chromium na lokálním demu před úpravou při dojezdu na konec soutěží zaznamenalo animované mezibarvy pod kurzorem. Po úpravě měly při 1120, 1366 a 1600 px obě tabulky po 80 snímků pouze dvě stálé barvy, beze změny počtu řádků a výšky. Ověřeno obnovení hledání, řazení, sloupcového filtru, velikosti stránky 50 a druhé stránky hráčů, oddělení Osob, obnovení filtru sportu, vysvětlivky sezóny a ročníku, šest přihlášení a kontakt spoluhráče při 390 a 1366 px. V historii s testovacími zprávami se tlačítko při plynulém návratu skrylo právě jednou. Celá E2E sada neběžela.

## 24. 12. 2026 — Soutěže, týmová komunikace a účast

Pracovní změny nad `3c0f488`. Prošly EventsTests a ConversationTests (39 testů s PostgreSQL), Vitest (156 testů ve 22 souborech), typecheck, lint, sestavení v Dockeru a kontrola konfigurace Compose. Lokální Maven používal JDK 21 s cílem Java 17. Schéma se neměnilo.

Na izolované kopii dema prošlo v Chromiu přihlášení správce, dvou trenérů, dospělého hráče, rodiče a dítěte. Ověřen návrat přihlášeného hráče z úvodní adresy na přehled, profil bez odkazu na nastavení, vlastní příspěvky bez filtrů, nabídka konverzace na soupisce a oba diagramy v nápovědě správce. Při posouvání seznamu soutěží v šířkách 1120, 1366 a 1600 px po 80 snímků zůstaly výšky a počty řádků obou tabulek stejné, bez přidávání a odebrání prvků uvnitř tabulek. Celá sada E2E ani celý backend neběžely.

## 23. 12. 2026 — Dialogy, příspěvky a tisk týmu

Prošly EventsTests a FeeTests (39 testů s PostgreSQL), celý Vitest (152 testů), typecheck, lint a sestavení v Dockeru. Po rozlišení nadpisů a řádků tiskového výstupu v testech a opakování po časovém limitu nápovědy prošlo všech 22 frontendových souborů. Playwright prošel na desktopu pro fees, integrated-workflows a calendar, na mobilu pro fees.

Na izolovaném demu Chromium při šířkách 1120, 1366 a 1600 px při scrollování nezaznamenalo změny DOM tabulky, posuny rozložení ani mezibarvy animace řádků. Ověřen týmový přehled trenéra bez vlastních předpisů, odpověď před seznamem spoluhráčů a načtení nového obrázku v nápovědě. Tisk zápasu s oběma soupeři (18 hráčů) i tréninku (14 hráčů) vytvořil po jedné straně A4. Trénink nezobrazil dostupnost ani nominaci.

## 23. 12. 2026 — Prohlídka funkcí

Prošel typecheck, cílený lint, produkční sestavení frontendu a šest kontrol Playwright na počítači a mobilu. Ověřeno střídání po 10 sekundách, ruční výběr, pauza, zvětšení a omezení pohybu. Po doplnění prolnutí ukázek a vlastního průběhu posunu prošlo všech šest kontrol znovu. Chromium zaznamenalo 51 kroků posunu na počítači a 50 při emulaci Pixelu 7. Při přechodu z kalendáře na soupisku zůstal v obou případech alespoň jeden obrázek plně neprůhledný po celou dobu měření.

## 23. 12. 2026 — Příspěvky, týmové akce a správa účtů

Na větvi `feat/club-portal-ux-and-reliability` nad cdda404 s lokálními změnami prošel po opravě přípravy soupeře celý Maven verify (232 testů, JDK 21, cílová Java 17). Po úpravě očekávání pro tréninky a omezení souběhu prošlo 150 testů Vitest (`--maxWorkers=1 --testTimeout=25000`), typecheck a lint. Produkční sestavení proběhlo v Dockeru (Java 17, Node 24.14). Po úpravě selektoru pro tabulku soupisky prošlo všech 16 desktopových a 3 mobilní testy Playwright nad oddělenými databázemi.

DemoExport vytvořil a obnovil data. V izolovaném demu mělo všech 87 osob e-mail i telefon. Přihlášení správce, trenéra, hráče, dítěte a rodiče uspělo. Chromium při posouvání tabulky předpisů v 60 vzorcích zachovalo řádky i výšku. Ověřena červená karta zrušeného předpisu, týmový přehled trenéra, zvýraznění týmu dítěte v pořadí a tisk soupisky 18 hráčů do PDF. Změny textů nápovědy jsou dostupné přes dynamický obsah.

## 23. 12. 2026 — Rozložení panelu týmové nominace

Prošel lint editoru, sedm testů EventDetail a produkční sestavení frontendu. V Chromiu na lokálním demu proběhlo otevření, kontrola výšky, zavření, opětovné otevření a změna výběru bez uložení. Při šířkách 1366, 390 a 350 px měl výběr výšku 44 px, seznam se posouval samostatně a nepřetékal vodorovně. Celý scénář calendar.spec.ts se znovu nespouštěl.

## 23. 12. 2026 — Funkce portálu a snímky z ukázkové instalace

Lint, typecheck a sestavení frontendu prošly. Snímky osmi oblastí vznikly z oddělené kopie s fiktivními daty, upravenými pouze pro snímky. Při prvním testu nesouhlasila očekávaná šířka s rozlišením 1280 × 824. Po opravě prošly čtyři cílené testy Playwright pro galerii, změnu funkce, zvětšení a zavření na desktopu i telefonu. Po výměně snímků prošlo znovu sestavení a stejné testy. Chromium načetlo všechny ukázky, všech osm souborů z HTTP odpovídalo místním souborům WebP. Kontrola veřejného obsahu i diffu prošla. Celá sada E2E se znovu nespouštěla.

## 22. 12. 2026 — Ukázky funkcí podle role na úvodu

Prošel lint, typecheck a Docker build frontendu. Playwright ověřil ruční změnu role při omezení pohybu v obou projektech. Chromium v lokálním demu ověřilo automatický přechod na správce a ruční volbu trenérů. Při šířkách 320, 375, 760, 768, 930 a 1200 px nepřetékal hlavní blok, text, přepínače ani ukázka. Spuštěny jen cílené scénáře galerie.

## 22. 12. 2026 — Galerie na úvodu a přihlášení

Prošly lint, typecheck a sestavení frontendu v Dockeru. Playwright ověřil ruční výběr s omezením pohybu na desktopu i mobilu. V lokálním demu Chromium ověřilo automatický přechod, pozastavení a skrytí galerie na přihlášení při šířce 390 px. Celá sada E2E znovu neběžela.

## 22. 12. 2026 — Odhlášení, příspěvky podle role, účast a obrázky v nápovědě

- Nad `1ca65f3` prošlo 28 EventsTests přes Maven s PostgreSQL v Testcontainers. Kontrola zahrnuje oddělení zveřejněného seznamu spoluhráčů od neveřejných záznamů a omezení samotné rodičovské vazby. Bez migrace.
- Po doplnění chybějících simulací routeru prošlo všech 148 testů ve 22 souborech Vitest, lint, typecheck a sestavení obou obrazů. Demo zachovalo původní databázi.
- V Chromiu prošlo odhlášení z Moje děti na /login a nové přihlášení jiného účtu na /dashboard. Přehled rodiče nabídl obě děti a vlastní předpisy, přechod na první dítě fungoval. V nápovědě se načetl obrázek. Správce na /fees viděl součet 75 000 Kč a otevřel filtr na seřazeném sloupci Předepsáno. U hráče se zobrazila nominace 18 osob bez sloupce Docházka v budoucím zápase.
- Při šířce 390 px změna dostupnosti odeslala PUT bez otevření panelu. Pro tento pokus byla odpověď záměrně nahrazena konfliktem 409, aby se v běžícím demu nezměnila data. Úspěšný zápis všech kombinací přes prohlížeč ani celá sada E2E se v tomto kroku neověřovaly.

## 22. 12. 2026 — P7–P9, historie zpráv, distribuce a demonstrační klub

- Pracovní strom nad `1ca65f3`. Maven `-o -B -ntp verify` prošel s 232 testy bez přeskočení na lokálním JDK 21. Po úpravě počítání přes SQL okno a doplnění identifikátoru chyby proběhlo dalších 11 úspěšných FeeTests a sestavení v Dockeru. Celá sada po těchto dvou změnách znovu neběžela.
- Frontend prošel lintem, typecheckem, 147 testy Vitest v 22 souborech (`--maxWorkers=2 --testTimeout=20000`) a produkčním sestavením Dockeru. Desktopové scénáře Playwright `fees` a `conversations` uspěly nad samostatnými prázdnými instalacemi. V obrazu bez připojeného svazku souhlasilo ID každé výchozí kapitoly s názvem Markdown souboru.
- DemoExport přes Testcontainers porovnal počty i otisky obsahu všech veřejných tabulek před zálohou a po obnovení do druhé DB. Vzniklo 87 osob, 75 účtů, 60 hráčů, 120 akcí, 36 zápasů, 35 revizí, 396 hráčských hodnot a 10 verzí osmi definic. Celkem 80 předpisů a 60 plateb. Aktivní předpisy 75 000 Kč, zaplaceno 46 000 Kč, zbývá 29 000 Kč. Filtr po splatnosti v prohlížeči vrátil 10. Celkem 180 zpráv a 2 803 doručení oznámení místo odhadu 100, protože příjemce určovala skutečná pravidla aplikace.
- V dočasné rozšířené kopii PostgreSQL potvrzeno 5 000 předpisů, 1 000 hráčů, 300 zpráv v nejdelším vlákně a 121 akcí v měsíci. Chromium při šířce 430 px zobrazilo 121 unikátních odkazů na akce. Kontrola `club_health.py` detekovala jednu výzvu bez adresáta, správně skončila kódem 1. Katalog zálohy i záznam o dokončení připomínek byly dostupné.
- `demo_benchmark.py` provedl 100 hledání po 20 položkách s 20 pracovními vlákny v jedné relaci. Původní p50/p95 při souběhu se sestavením 7 390/10 559 ms, bez sestavení 2 098/3 141 ms. Po úpravě na count přes SQL okno při startu další instalace 2 490/5 206 ms, po zahřátí 1 436/2 739 ms. Jednotlivé běhy nejsou garancí výkonu. Doba čekání konkurenčních zápisů a počet SQL dotazů nebyly instrumentovány.
- Lokální dvojice obrazů s `/api` za Caddy. První kontrola narazila na ještě nepřipravené TLS, po přidání opakování health požadavku prošel `frontend-release.spec.ts` včetně změny profilu, druhé karty, odhlášení a expirace. V obnoveném běžném demu proběhlo přihlášení, čtení `/auth/me` a odhlášení u všech sedmi rolí uvedených v [návodu](demo.md).
- Statická kontrola YAML workflow, syntaxe tří skriptů Bash, konfigurace základního, vývojového, produkčního a testovacího Compose. Publikace do GHCR ani GitHub Release neproběhly. Celá matice CI, simulace přerušení vydání, pilot v klubu, čtečky obrazovky a obnova přístupu jediného správce zůstávají bez akceptace.

## 22. 12. 2026 — Frontend, kalendář a obnova úhrady

- Pracovní změny nad `1ca65f3`. Prošly `npm run lint`, `npm run typecheck`, produkční sestavení v Dockeru a `npm test -- --maxWorkers=2 --testTimeout=20000` (146 testů ve 22 souborech). Vitest běžel s prodlouženým limitem. Pokrytí zahrnuje načtení více stran měsíce, odpověď za jedno ze dvou dětí a společné uložení nominace více hráčů.
- V izolovaném Compose s vlastní čistou databází pro každý scénář prošly v emulaci Pixel 7 scénáře `club-setup`, `calendar` a `fees`. První pokus u správy sportů a příspěvků odhalil kolizi popisků skrytých filtrů s formuláři. Po úpravě filtrů prošly oba scénáře. U úhrady se po ztrátě odpovědi a obnovení stránky zobrazila jediná položka v historii. Desktopový scénář `fees` ověřil opakování se stejným ID a obsahem.
- Na desktopu prošly v Compose také `competitions` a `guardians`. Scénář `roster` prošel s lokálním sestavením Next.js a odděleným backendem a PostgreSQL v Dockeru. Rozložení vybraných obrazovek v Chromiu při šířkách 320, 360 a 1280 px jsem kontroloval se simulovanými odpověďmi API. Fyzické telefony a kompletní produkční akceptace zůstávají otevřené.

## 20.–21. 12. 2026 — Aktualizace docházky a přehledu v PR #96

- Prošly frontendové kontroly `npm run lint`, `npm run typecheck`, `npm test` (144 testů ve 22 souborech) a produkční sestavení. Kontroly zahrnují souběžnou úpravu docházky trenérem jednoho ze dvou týmů, zachování rozepsané poznámky, součet pouze svěřených hráčů, obnovu nabídky tréninků a odpovědí i změnu výběru po odebrání tréninku.
- V dočasné sestavě s lokálním HTTP, PostgreSQL 16, Spring Boot a Next.js prošlo v Chromu 11 desktopových scénářů Playwrightu. Šlo o `auth` (3), `help-runtime`, `calendar`, `fees`, `guardians`, `club-setup`, `competitions`, `match-formats` a `roster`. Scénáře přebírající správu klubu měly každý vlastní čistou databázi.
- V emulaci Pixel 7 prošlo dalších 5 běhů (`auth`, `help-runtime`, `calendar`). Ověření nepokrývalo celé P9 ani produkční HTTPS.

## 18. 12. 2026 — Oprava frontendového CI na PR #96

- Původní běh CI na `a641303` hlásil 29 selhání frontendových testů. Backend a kontrola veřejného obsahu a Compose prošly.
- Lokálně prošlo devět testů správy soutěží a ročníků. Scénáře pokrývají založení a přejmenování soutěže z panelu ročníku, zachování rozepsané konfigurace a odeslání ročníku s původní volbou soutěže, sezóny a formátu.
- V úplné lokální sadě prošlo 141 ze 142 testů. U testu dětského účtu vypršel čas při vyplňování formuláře po znacích. Po přímém vyplnění polí prošlo všech 17 testů sady P3 včetně ověření obsahu požadavku a vymazání hesla při konfliktu. Prošly také lint, typecheck a produkční frontendový build.

## 18. 12. 2026 — Rozšíření aplikační nápovědy

- Prošlo sedm testů nápovědy včetně nabídky pro hosta, nedokončený a běžný účet, trenéra, správce s více vazbami a dětský účet. Test detailu ověřil nadpis postupu, odkaz do aplikace a označení aktivní kapitoly.
- Kontrola obsahu ověřila metadata 31 kapitol a cíle 71 interních odkazů. Prošly také lint upravených komponent, typecheck a kontrola veřejného obsahu.
- `scripts/check_help_container.sh` sestavil produkční frontend a v témže běžícím kontejneru ověřil úpravu JSON, přidání a změnu Markdownu a přednost Markdownu při shodném názvu kapitoly.

## 17. 12. 2026 — Přihlášení, navigace a potvrzení výsledku

- Na produkčním frontendu v izolovaném Compose proběhlo přihlášení správce, trenéra, rodiče a hráče. Na mobilní šířce 390 px bylo ověřeno zobrazení a skrytí hesla, odkaz na návod obnovy a zobrazení formuláře bez vodorovného posuvu. Playwright na desktopu i emulovaném mobilu ověřil formuláře bez JavaScriptu, registraci, přihlášení, odhlášení a výpadek API.
- Návrat z detailu akce zachoval měsíc, typ i tým. Rodič se z detailu částečně uhrazeného předpisu vrátil k příspěvkům stejného dítěte. Po zveřejnění tréninku se karta **Nejbližší akce** i oznámení aktualizovaly bez obnovy stránky.
- U soutěžního zápasu dvou klubových týmů dostal trenér jednoho týmu vysvětlení oprávnění. Správce viděl konkrétní chybějící údaje v návrhu i v tabulce účastníků. Po zápisu docházky a nastoupení potvrdil výsledek a zápas přešel do stavu **Dokončeno**.
- Prošly lint, typecheck, 139 testů Vitest, 232 backendových testů přes Maven a Testcontainers, produkční sestavení obou kontejnerů, kontrola veřejného obsahu a kontrola Git diffu. Desktopové scénáře Playwright prošly včetně návratu rodiče, kontroly docházky a nastoupení, potvrzení výsledku i zobrazení historie po opravě.

## 17. 12. 2026 — Příspěvky, živý kalendář a docházka (#88–#90)

- Pracovní strom z `0badf96` byl ověřen v Chromium proti Spring API a izolovanému PostgreSQL 16. Testovací účty zastupovaly správce, trenéra bez role ADMIN, hráče, schváleného rodiče, dítě a člena bez vazby. Samostatně proběhlo přihlášení a zápis docházky přes produkční frontend v Compose.
- Správce vystavil předpisy ve skutečném UI. Vlastní a rodičovský přehled načetly nový předpis a ukázaly splatnost, stav a součty. Po částečné úhradě rodič v detailu viděl nový zůstatek. Cizí účet dostal HTTP 404 a dětský účet HTTP 403 při přímém požadavku na detail.
- V oddělených relacích byl koncept skrytý. Po publikaci přibyla akce v otevřeném kalendáři, oznámení v seznamu a v Přehledu během tří sekund bez obnovení stránky. Měsíc, typ i tým zůstaly vybrané a cizí akce se nezobrazila.
- Trenérův zápis ihned změnil řádek a souhrn docházky. Souběžný zápis ze správcovské relace zobrazil aktuální hodnoty vedle rozepsané poznámky. Neúspěšný zápis při simulovaném výpadku zachoval poslední uložený stav, filtr i formulář.
- Prošly lint, typecheck, 137 testů Vitest, desktopový scénář `fees.spec.ts`, produkční build frontendu v Dockeru, kontrola veřejného obsahu, konfigurace Compose a kontrola Git diffu. Build hlásil varování Turbopacku u existujícího dynamického načítání nápovědy. Backend byl sestaven bez běhu sady Maven testů.

## 14. 12. 2026 — Nápověda, schránky a odhlášení (#86, #87, #91–94)

- Lokální Java 17 sestavila JAR. V izolované kopii prošlo 38 testů `EventsTests` a `ConversationTests`. Kvůli nedostupnému Dockeru se v této kopii změnil pouze způsob spuštění databáze na samostatný PostgreSQL 16.16. V repozitáři zůstávají Testcontainers.
- Node 24.14.0, `npm ci`, lint, typecheck, 135 testů Vitest a produkční sestavení prošly.
- Playwright nad samostatným Next.js, Spring Boot a čistými testovacími databázemi prošel na desktopu i emulovaném mobilu. Zahrnuje odhlášení z nápovědy, oddělené relace trenéra a dítěte, doručení a přečtení zprávy a změnu i přidání kapitoly v běžícím procesu. Desktopový scénář kalendáře ověřil příchod oznámení do otevřené schránky, počet a jednotlivé i hromadné přečtení.
- Konfigurace Compose pro lokální i produkční sestavu prošla kontrolou. Lokálně neběžel kontejnerový test ani scénář expirace přes HTTPS.

## 12. 12. 2026 — Agregace, rollback, souběh a lokální obnova hesla

- Offline Maven `verify` nad pracovním stromem z `bc52332` na Java 21 (cílový bytecode Java 17) a izolovaných kontejnerech PostgreSQL 16 prošlo s **214 testy**, bez chyb a přeskočených případů. Prošlo i sestavení JAR.
- Přibylo 11 případů pro agregace z více zápasů a následnou opravu, rollback publikace akce a potvrzení výsledku, obě pořadí vytvoření akce a archivace i doplacení a upomínky, oba způsoby konfigurace obnovy hesla, neshodu hesel a spuštění příkazu bez terminálu. Testy úspěšné obnovy používají náhradu konzole se skutečnou databází.

## 12. 12. 2026 — Integrace týmových změn #58–#69

- Izolované Maven `verify` na Java 17 a PostgreSQL 16 prošlo se **203 testy** a sestavením JAR. Čisté databáze použily migrace až do V17. Současně prošel cílený upgrade pravidel z V14 na V15.
- Na Node 24.14.0 prošly lint, TypeScript, **115 testů Vitest** a produkční Next.js build. Prošly kontrola veřejného obsahu, validace vývojové, hlavní i produkční konfigurace Compose a kontrola Git diffu.
- Playwright `integrated-workflows.spec.ts` prošel v Chrome na desktopu i v mobilním rozměru nad Spring API a produkčním Next.js. Každý průchod použil vlastní čistou databázi. Ověřil žádost o propojení, stažení a zamítnutí, zachování osoby a účtu při propojení, obnovu hesla a zneplatnění relace, pozdní přidání hráče a archivaci po zrušení neodehraného zápasu.

## 12. 12. 2026 — Upgrade konverzací z V14 na V17

- Cílený Maven test `ConversationUpgradeTests` na Java 17 a izolovaném PostgreSQL 16 prošel. Spring automaticky aplikoval V15–V17 na databázi V14 s existujícími účty, uzavřenou účastí a zprávami. HTTP ověřilo přihlášení původními hesly, autorství zpráv, nepřístupnost konverzace během odchodu a novou viditelnost po opětovném připojení. SQL ověřilo původní časy uzavřeného období.

## 11. 12. 2026 — Validace stránkování

- Dva cílené HTTP scénáře nad původní implementací potvrdily, že příspěvky a konverzace při neplatné stránce neposílaly název pole v `fieldErrors`.
- Po sjednocení validace prošlo `mvnw.cmd -o -B -ntp clean verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers. Všech **188 testů** prošlo bez chyb a přeskočení a sestavil se JAR. HTTP testy ověřily označení parametrů `page` a `size`, odmítnutí nečíselné velikosti a platné mezní velikosti 1 a 100.


## 12. 12. 2026 — Omezení přihlášení (#41)

- Cílené unit a HTTP testy ověřily časové okno, souběh, vyčerpání kapacity, nový pokus z další session, odpověď 429 s `Retry-After` a funkční přihlášení jiného účtu na stejné adrese. HTTP běželo na Java 17 a izolovaném PostgreSQL 16.
- Produkční konfigurace prošla validací Compose a Caddy. Oddělený test proxy ověřil odstranění klientského `Forwarded` a nahrazení klientského `X-Forwarded-For` skutečnou zdrojovou adresou. Veřejné nasazení nebylo v tomto testu použito.

## 10. 12. 2026 — Pořadí týmových konverzací

- Nový HTTP regresní test na původním řazení selhal, protože zpráva neposunula starší vlákno na první stránku. Po opravě prošlo `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers. Prošlo všech 189 testů a sestavení JAR. Dva nové případy ověřují omezení viditelnosti podle času připojení a stabilní pořadí při shodě času.

## 10. 12. 2026 — příspěvky a týmové zprávy po začlenění nové verze

- Na Node 24.14.0 prošly ESLint, TypeScript při produkčním Next.js buildu a **115 testů Vitest**. Playwright proti skutečnému Spring API a samostatné PostgreSQL 16 ověřil desktop i mobil pro oba scénáře. U příspěvků prošlo vystavení z panelu, uložení z buňky, bezpečné opakování úhrady, storno v tabulce, zobrazení zůstatku rodiči a zamítnutí přístupu CHILD. U zpráv prošlo založení konverzace, hledání bez diakritiky, odeslání klávesou Enter, přidání účastníka, načtení starší stránky bez ztráty novějších zpráv, režim čtení v archivu a odchod. Historie přidaného účastníka začínala až po jeho připojení.
- Na Java 17 prošlo všech **187 backendových testů**. Přebalení JAR v původním `target` zastavil zámek běžícího dema. Spustitelný JAR vznikl v oddělené složce a použily ho průchody Playwright. Prošly kontrola veřejného obsahu, validace Compose a kontrola diffu.
- Ukázková databáze byla před migrací zálohována a po startu nové verze doplněna o 27 finančních předpisů a čtyři konverzace. Chromium ověřil hledání v naplněném seznamu konverzací, chat na šířce 320 px a přechod z editovatelné tabulky předpisů do historie úhrad.

## 8. 12. 2026 — Hraniční větve backendu

- Úplné Maven `verify` na `c58fefb` prošlo se **187 testy**, včetně sestavení JAR. Žádný test neselhal ani se nepřeskočil. Běh použil Temurin 17.0.21, izolovaný PostgreSQL 16 přes Testcontainers a JaCoCo 0.8.12. Změny od `9a1342a` rozšiřují testy.
- Pokrytí řádků Java vzrostlo z **94,69 % (4 122 / 4 353)** na **96,37 % (4 195 / 4 353)** a pokrytí větví z **78,14 % (1 362 / 1 743)** na **86,63 % (1 510 / 1 743)**. Validace hodnot statistik a pravidla přístupu CHILD dosáhly **100 % větví**. Měření používá stejný rozsah tříd jako předchozí běh.
- Mezi **233 nevykonanými větvemi** jsou i obrany proti stavům, které databáze nedovolí. [Databázové pravidlo formátu](../backend/src/main/resources/db/migration/V5__match_formats.sql) vynucuje povinné části pro `WON_PARTS`, takže [kalkulačka skóre](../backend/src/main/java/cz/jpmad/springprojecttemplate/service/result/MatchScoreCalculator.java) s uloženým formátem nemůže vyhodnotit `WON_PARTS` zároveň s `periodsRequired=false`. [Migrační test](../backend/src/test/java/cz/jpmad/springprojecttemplate/MatchFormatMigrationTests.java) ověřil odmítnutí tohoto stavu. [Databázový trigger V3](../backend/src/main/resources/db/migration/V3__teams_seasons_and_memberships.sql) také brání vzniku hráčského profilu bez data narození i jeho pozdějšímu smazání z osoby hráče.

## 12. 12. 2026 — Frontendové issues #39, #40, #42, #45, #46 a #47

- Produkční Linuxový obraz Next.js 16.5.1 prošel čistou instalací npm a sestavením. Audit všech zamčených závislostí hlásil 0 nálezů ve Windows i v Linuxovém buildu. Vitest ověřil **125 testů** včetně limitu hesla s diakritikou, pořadí oznámení, odhlášení u obou stavů profilu a okamžité aktualizace účtu při pomalém načítání seznamu.
- V izolované sestavě Caddy, Next.js, Spring a PostgreSQL ověřil Node certifikát vůči testovací CA a přítomnost HSTS. Kompilované klientské soubory prošly kontrolou vůči jednorázovým hodnotám pro databázi a nastavení klubu.
- Chromium na skutečném HTTPS ověřilo nápovědu, bezpečné vykreslení textu, čerstvé CSRF u přihlášení a doplnění profilu, HttpOnly a Secure cookie, zákaz rámců, samostatný nonce pro každý dokument a `no-store` u dokumentu i profilu z API. Odhlášení ve druhé záložce odstranilo předchozí údaje i z první. Ověřený běžný účet dostal 403 u správy účtů. Po skutečném vypršení minutové relace dostal prohlížeč 401 a ani historie navigace neobnovila profil předchozí relace.
- ESLint, TypeScript, produkční build a kontrola tří konfigurací Compose prošly. Izolované průchody Playwright ověřily přehled oznámení z kalendáře, výběr hráče ve statistikách po uložení docházky a zachování dokumentu a posunu po správní změně účtu. Prošly také mobilní průchody soutěžemi včetně souběžné úpravy pravidel, členstvím a úhradami a desktopové týmové zprávy.

## 12. 12. 2026 — Klubový přehled, profily a správa v tabulkách

- Po začlenění `bc52332` prošlo backendové Maven `verify` s Java 17 a izolovaným PostgreSQL 16. Prošlo **203 testů** a sestavení JAR.
- Po čisté instalaci npm prošly ESLint, TypeScript a produkční Next.js build. Vitest na Node 24.14.0 ověřil **120 testů** se dvěma workery a limitem 15 sekund na test kvůli pomalejšímu běhu UI testů na tomto stroji. Testy rozlišují dostupnost a docházku, vyřazené účastníky a přístup ke grafu.
- Sedm průchodů Playwright nad skutečným Spring API použilo vlastní izolovanou databázi. Ověřily mobilní kalendář a přenos odpovědi do grafu, mobilní profil a historii členství, zavření panelu formátu kliknutím mimo něj, obnovu hesla a archivaci po zrušení neodehraného zápasu, potvrzení a opravu výsledku s přepočtem statistik hráče, týmové zprávy na desktopu a příspěvky na mobilu.
- Prošly kontrola veřejného obsahu, validace hlavní, vývojové i produkční konfigurace Compose a kontrola Git diffu.

## 11. 12. 2026 — Rozsah stránkování sportů

- `mvnw.cmd -o -B -ntp -Dtest=IdentityAndClubSetupTests verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 10 testů bez chyb. HTTP test pokryl odmítnutí příliš velkého offsetu s označením pole `page` a prázdnou stránku na nejvyšším povoleném offsetu.

## 8. 12. 2026 — Rozšíření backendových regresních testů

- Na větvi `refactor/backend-readability` prošlo úplné Maven `verify` se **107 testy** na `67e94d1` a se **116 testy** na `9a1342a`. Oba běhy použily Temurin 17.0.21, izolovaný PostgreSQL 16 přes Testcontainers a JaCoCo 0.8.12. V obou bězích se sestavil JAR a žádný test neselhal ani se nepřeskočil.
- Mezi změřenými revizemi se změnily pouze testy. Pokrytí řádků Java vzrostlo z **90,99 % (3 961 / 4 353)** na **94,69 % (4 122 / 4 353)** a pokrytí větví ze **75,62 % (1 318 / 1 743)** na **78,14 % (1 362 / 1 743)**. Report nově zaznamenal pokrytí u 18 dříve nepokrytých metod REST controllerů. Na konci běhu měl pokrytí každý obslužný handler v reportu.
- Scénáře pokrývají členství a správní výpisy, přístup k detailu účtu a soutěže, životní cyklus události a účasti, historii a aktivaci statistické definice, opravu zápisu s historickou statistikou, bonus za nájezdy a finanční součty bez zrušených předpisů. Rozsah scénářů vychází z T11 a navazuje na R01–R03, R06–R07, R10, R12–R14 a R16. [Mapa testů](test-coverage.md)

## 11. 12. 2026 — Opakované odeslání týmové zprávy

- `mvnw.cmd -o -B -ntp -Dtest=ConversationTests verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers sestavilo JAR. Všech 5 HTTP testů prošlo. Pokryly opakování se stejným UUID, konflikt při změně textu, autora či cílové konverzace a odmítnutí po ztrátě přístupu.
- Na Node 24.14.0 prošly frontendový lint, TypeScript, sada Vitest i produkční build. Komponentový test ověřil, že po chybě spojení odešle formulář stejný text se stejným UUID.

## 8. 12. 2026 — Interní refaktor backendu

- Na větvi `refactor/backend-readability` prošlo `mvnw.cmd -B -ntp clean verify` na Java 17 se **107 testy** a sestavením JAR. Integrační a migrační testy použily izolovaný PostgreSQL 16 přes Testcontainers. HTTP testy ověřily sportovní i finanční schránku, týmová členství a přístupy účtů.
- Dokument `/api/v3/api-docs` se proti revizi `d9c9afd` shodoval po sjednocení náhodně přiděleného portu testovacího serveru. Shodovalo se **103 cest, 132 operací a 159 schémat**, včetně všech `operationId`.

## 7. 12. 2026 — Čitelnost backendu

- Na revizi `b0de29e` a ve větvi `refactor/backend-readability` se na Temurin Java 17.0.21 porovnaly výstupy čisté kompilace. Po odebrání ladicích tabulek se všech **265 produkčních a 45 testovacích tříd** shodovalo bajt po bajtu, včetně instrukcí, anotací a řetězců SQL.
- Před úpravou i po ní prošlo `mvnw.cmd -B -ntp clean verify -Dmaven.compiler.debug=false` se **107 testy** a sestavením JAR. Integrační a migrační testy použily izolovaný PostgreSQL 16 přes Testcontainers. Prošla kontrola veřejného obsahu i `git diff --check`.

## 10. 12. 2026 — Dokončení zápasu při potvrzení výsledku

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 188 testů bez chyb a přeskočení. HTTP kontroly pokrývají neúplnou docházku, souběžné potvrzení, okamžité započtení do tabulky a souhrnných statistik, kompatibilní opakované dokončení a rozpor docházky u starších výsledků. Změněný scénář Playwright prošel syntaktickou kontrolou `node --check`. Browserový běh neproběhl.

## 3. 12. 2026 — Integrace P7 do main

- Java 17 a izolovaný PostgreSQL 16: `./mvnw -B -ntp verify` prošlo se **103 testy** a sestavením JAR. Čistý start aplikoval V1–V13. Upgrade V12 → V13 zachoval předpisy i ostatní data. HTTP a databázový test ověřily odmítnutí změny hranic sezóny použité v předpisu i povolené přejmenování.
- Na Node 24.14.0 prošly ESLint, TypeScript, **113 testů v 15 souborech** a produkční build Next.js.
- Playwright `fees.spec.ts` prošel na desktopu i mobilu, s čistou PostgreSQL 16 pro každý průchod. Server uložil první platbu, klient nedostal výsledek zápisu ani ověření a poté zopakoval původní požadavek se stejným UUID. Historie obsahovala jediný záznam této platby.
- Prošly kontrola veřejného obsahu, validace vývojové, hlavní i produkční konfigurace Compose a kontrola diffu.

## 10. 12. 2026 — Návrat do týmové konverzace

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 188 testů bez chyb. HTTP průchod ověřil zamítnutí návratu bez týmového kontextu, opětovné pozvání, skrytí starších zpráv po návratu a zachování autorství i neměnné historie účasti.

## 2. 12. 2026 — P8 týmové konverzace ve vývojové větvi

- Na Java 17 prošlo úplné `mvnw.cmd -B -ntp verify` se **106 testy** a sestavením JAR. Čistý start aplikoval tehdejší V1–V13 s pracovní migrací P8. Upgrade V12 → V13 zachoval předchozí data, včetně sportovního oznámení, jeho doručení, předpisu a platby. Kontrolní součty V1–V12 zůstaly stejné.
- HTTP scénáře nad PostgreSQL 16 ověřily přístup trenéra, rodiče a CHILD, odmítnutí správce bez účasti, omezení správy na zakladatele, CSRF, validaci textu, stránkování položek i počtů od připojení, stabilní souběžné odesílání a zachování autorství. Ověřily také dvě rodičovské vazby, ztrátu poslední vazby a neobnovení účasti po opětovném schválení, zákaz po deaktivaci, přerušení členství a odchod z archivované konverzace.
- Na Node 24.14.0 prošly ESLint, TypeScript, **113 testů Vitest** a produkční Next.js build. Vitest proběhl s volbou `--maxWorkers=2` a s výchozí adresou API. Adresa testovacího API byla předána až produkčnímu buildu pro průchod v prohlížeči.
- Playwright `conversations.spec.ts` prošel v Chrome na desktopu i v mobilním rozměru proti Spring API a produkčnímu Next.js standalone. Každý průchod použil vlastní čistou PostgreSQL 16. Trenér založil konverzaci, CHILD odeslal odpověď, později přidaný rodič viděl pouze zprávy od svého připojení a mohl z archivované konverzace odejít. Přímý přístup správce bez účasti skončil 404.
- Prošly kontrola veřejného obsahu, validace hlavní konfigurace Compose a kontrola diffu. Databázové kontroly proběhly výhradně v dočasných testovacích kontejnerech.

Pro zopakování browserového testu použijte čistou izolovanou PostgreSQL, odpovídající `E2E_BASE_URL` a `E2E_API_URL` a shodný soukromý instalační token pro backend a `E2E_SETUP_TOKEN`. Z `frontend/` spusťte `npm run test:e2e -- conversations.spec.ts --project=desktop --workers=1` s `E2E_SETUP_PROJECT=desktop`. Pro mobil použijte druhou čistou databázi a v obou volbách `mobile`.

## 12. 12. 2026 — Společný výpočet zůstatku příspěvků

- Všech 9 HTTP testů `FeeTests` prošlo na Java 17 a izolovaném PostgreSQL 16. Nový průchod ověřil ručně zapsané částečné úhrady, doplacení i storno. Porovnal zůstatky v detailu, stránce a součtech po měnách s doručenými upomínkami a ověřil deduplikaci opakovaného běhu.

## 1. 12. 2026 — P7 členské příspěvky

- Na Java 17 prošlo úplné `mvnw.cmd -B -ntp verify` se **102 testy** a sestavením JAR. Čistý start aplikoval V1–V12. Upgrade V11 → V12 zachoval existující sportovní oznámení, jeho doručení a kontrolní součty předchozích migrací.
- HTTP testy ověřily přesné desetinné řetězce, platby 400 a 600 Kč včetně archivované sezóny, storno a audit, opakování se stejným UUID, odmítnutí přeplacení a souběh. Ověřily vlastní a rodičovský rozsah položek, počtů i součtů, zákaz pro trenéra bez finanční vazby a zákaz pro CHILD. Úloha výzev prošla kontrolou pražského dne, předstihu, prodlení po odstávce, změny splatnosti, souběžného doručení, chybějícího adresáta a vyřazení zaplaceného či zrušeného předpisu. Finanční výzva byla pro CHILD skrytá ve všech operacích schránky i při přímém požadavku se známým UUID.
- Na Node 24.14.0 prošly ESLint, TypeScript a produkční Next.js build. Playwright `fees.spec.ts` prošel v Chrome na desktopu i v mobilním rozměru proti Spring API a vývojovému Next.js. Každý průchod použil vlastní čistou PostgreSQL 16. Scénář ověřil vystavení a změnu předpisu, výpadek s vědomým opakováním totožného požadavku, úhrady, storno, rodičovské zobrazení a odmítnutí přístupu CHILD. První browserový pokus očekával jiný stavový kód odhlášení. Po opravě testu prošly oba průchody.
- První pokus o `npm test` se ve Windows zastavil při startu Vitest kvůli chybějícímu nativnímu modulu Rolldown. Po spuštění `npm ci --include=optional` přímo pod projektovým Node 24.14.0 se modul nainstaloval a `npm test` prošlo se **113 testy v 15 souborech**, včetně testu opakování zápisu platby po výpadku. `package.json` a `package-lock.json` zůstaly beze změny. Tím je validace P7 uzavřena.
- Prošly kontrola veřejného obsahu, validace hlavní konfigurace Compose a kontrola diffu. Databázové kontroly proběhly výhradně v dočasných testovacích kontejnerech.

## 12. 12. 2026 — Tabulkový zápis statistik hráčů

- Prošly `npm run lint`, `npm run typecheck`, všech 115 testů Vitest a `npm run build`. Komponentový scénář přes REST klienta rozlišuje přesné celé číslo, nulu a vymazanou buňku a ověřuje zachování hodnot skrytého sloupce.
- Playwright `match-results.spec.ts` prošel na desktopu proti Spring API, produkčnímu Next.js a čerstvé izolované PostgreSQL 16. Ověřil zápis tabulkové hodnoty, potvrzení a opravu výsledku i výsledný statistický souhrn.

## 10. 12. 2026 — plovoucí chyby při ukládání

- Chromium nad obnoveným izolovaným demem ověřil chybu nahoře uprostřed na šířkách 1280 a 320 px, polohu upravovaného řádku, označení neplatné buňky, zachování rozepsané hodnoty po zavření hlášky a zobrazení chyby při opakovaném pokusu. V bočním panelu ověřil také hlášku při simulovaném konfliktu API. Potvrzení úspěchu se zobrazilo vpravo dole a samo zmizelo.
- Playwright s oddělenými PostgreSQL kontejnery ověřil opravu po chybném uložení řádku, skutečné uložení hráče a validaci termínu akce na mobilu. Prošel produkční Next.js build včetně TypeScriptu, ESLint a **113 testů Vitest**.

## 8. 12. 2026 — plovoucí potvrzení uložení

- Chromium nad běžícím demem ověřil potvrzení uložení mimo hlavní obsah, polohu tabulky před zobrazením a po něm, automatické skrytí a ruční zavření na šířce 320 px. Pro tento průchod prohlížeč simuloval odpověď na zápis osobních údajů, takže uložené údaje v demu se nezměnily.
- Oddělené průchody s PostgreSQL 16 ověřily skutečné uložení e-mailu a potvrzení bez posunu tabulky na desktopu. Na mobilu prošly odkazy z bublin od založení sportu a týmu po naplánování akce, uložení členství a potvrzení nominace. Prošel produkční Next.js build včetně TypeScriptu, ESLint a **113 testů Vitest** po prodloužení limitu pro vykreslení v testech soutěží.

## 8. 12. 2026 — údaje hráče v tabulce a boční panely

- Chromium nad izolovaným demem ověřil všech pět osobních sloupců, otevření editace prvního řádku bez posunu stránky a zrušení klávesou Esc. Prošly také otevření a zavření panelu pro založení hráče a přiřazení do týmu, návrat fokusu na akci řádku a panel účtů na desktopu i při šířce 320 px.
- Na Node 24.14.0 prošly ESLint, TypeScript při produkčním buildu a **113 testů Vitest**. Playwright v oddělených PostgreSQL kontejnerech ověřil na desktopu správu formátů v panelu včetně zachování rozpracovaných údajů při konfliktu a na mobilu správu účtů, rodičovských vazeb a odvolání starých přihlášení.
- Desktopový průchod založil hráče, uložil změnu e-mailu přímo v tabulce přes Spring REST API a po obnovení stránky ověřil novou hodnotu. Prošel také test historie členství a rozsahu údajů ve čtecím API hráče. Mobilní průchod ověřil výběr týmu v bočním panelu, uložení členství a navazující práci s kalendářem.

## 8. 12. 2026 — zarovnání stránkování

- Chromium nad lokálním demem ověřil patičku na šířkách 1280, 768, 390 a 320 px. Velikost stránky, rozsah řádků a šipky ležely na jedné vodorovné lince. Ovládací prvky držely vodorovnou pozici při přechodu z rozsahu 1–20 na 21–40. Na 320 px fungoval výběr 50 řádků i stránkování veřejného seznamu týmů.
- V prohlížeči prošly tři stavy řazení sloupce a návrat k výchozímu pořadí. Prošly produkční build, TypeScript, ESLint a **112 testů Vitest**.

## 8. 12. 2026 — řazení a hledání v administračních tabulkách

- Chromium nad běžícím lokálním demem ověřil hledání bez diakritiky u hráče mimo první stránku API, hledání ve více sloupcích definic statistik, oba směry řazení a stránkování setříděného seznamu. Při aktivním hledání prošlo otevření existující buňky i založení a zrušení nového řádku na šířce 320 px bez rozšíření stránky.
- Na Node 24.14.0 prošly ESLint, TypeScript, produkční build a **112 testů Vitest**. Prohlížečové ověření použilo izolovanou databázi dema se 160 smyšlenými hráči. Prošly také kontrola veřejného obsahu, validace Compose a kontrola diffu.

## 8. 12. 2026 — administrace a přímá editace v tabulkách

- Na Node 24.14.0 prošly čistá instalace přes `npm ci`, ESLint, TypeScript, **111 testů Vitest** a produkční Next.js standalone build. Spring JAR pro prohlížečové testy vznikl z aktuálních zdrojů na Java 17.
- Playwright ověřil správu sportů na desktopu i v mobilním Chromiu. Založil řádky v tabulce, přešel klávesou Tab do další buňky, otevřel nápovědu, zrušil nový řádek přes Esc, uložil změnu názvu a stavu Enterem a ověřil trvalé uložení přes Spring API. Mobilní průchod ověřil také šířku 320 px.
- Desktopové testy ověřily formáty zápasu, soupisky obou sportů, přímou změnu členství a zachování jeho historie. Mobilní testy pokryly kalendář, soutěže a přihlášky obou sportů a rodičovské vazby včetně revokace starých přihlášení. Na desktopu i mobilu prošel výsledek zápasu s opravou a statistikou hráče. Mobilní průchod ověřil, že formulář výsledku a statistiky nerozšiřují stránku. Každý průchod používal vlastní dočasný kontejner PostgreSQL 16.
- Prošly kontrola veřejného obsahu, validace hlavní konfigurace Compose a kontrola diffu.

## 29. 11. 2026 — P6 individuální a týmové statistiky

- Na Java 17 prošlo `mvnw.cmd -B -ntp verify` s **98 testy** a sestavením JAR. Testcontainers použil izolovanou PostgreSQL 16. Čistý start aplikoval V1–V11 a migrační test ověřil upgrade V10 → V11 a zachování výsledkových dat.
- HTTP scénář ověřil příslušnost statistiky ke sportu, přesnost hodnot, povinné nastoupení, změnu docházky před potvrzením, uzamčení použitého významu, zachování historického názvu, přístup trenéra, rodiče a CHILD a vyřazení hodnot z agregací po anulování.
- Na Node 24.14.0 prošly ESLint, kontrola TypeScriptu, **110 testů Vitest** a produkční Next.js build. Komponentový test ověřil přenos přesného celočíselného řetězce většího než bezpečný rozsah JavaScriptu.
- Playwright `match-results.spec.ts` prošel na desktopu i mobilu proti Spring API a vývojovému Next.js. Každý průchod použil vlastní čistou PostgreSQL. Scénář založil definici v administraci, zaznamenal skutečné nastoupení, uložil a opravil výsledek s hodnotou a ověřil historii i souhrn hráče a týmu. Při prvním pokusu chybělo povinné datum narození ve smyšleném testovacím profilu. Po jeho doplnění prošly oba průchody.
- Prošly kontrola veřejného obsahu, validace hlavní konfigurace Compose a kontrola diffu. Úplná akceptace E3 nad oběma sporty zůstává součástí společného ověření.

## 10. 12. 2026 — Uzamčení pravidel při potvrzení výsledku

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 189 testů bez chyb. HTTP testy ověřily změnu pravidel mezi návrhem a potvrzením, přejmenování formátu a trvalý zámek po anulování. Test migrace V14 → V15 ověřil uvolnění starého zámku z návrhu a zachování zámků i výsledkové historie po potvrzení a anulování.

## 29. 11. 2026 — P6 soutěžní pořadí

- Cílený Maven běh `StandingCalculatorTests,EventsTests,CompetitionMigrationTests` na Java 17 prošel s **9 testy**. Nad izolovanou PostgreSQL 16 ověřil upgrade V9 → V10, výpočet po dokončení a anulování, stejný rozsah položek a počtů kalendáře, CHILD a oddělení cizího ročníku, úplnou skupinu a navázání rozhodnutí shody. Jednotkové testy ověřily data fotbalu i basketbalu, chybějící vzájemná utkání, restart minitabulky, kontumaci a poměr skóre.
- Na Node 24.14.0 prošly lint, kontrola typů, **109 frontendových testů** a produkční Next.js build. Nový průchod stránkou soutěžního pořadí v Playwrightu v tomto běhu neproběhl.

## 12. 12. 2026 — Společný pohled na oficiální výsledky (V19)

- Všech 21 HTTP testů `EventsTests` prošlo na Java 17 a izolovaném PostgreSQL 16. Doplněné kontroly současně ověřily pořadí, týmové výsledky a hráčské starty ve fázích návrhu, potvrzení, rozpracované opravy, potvrzené opravy a anulování. Starší potvrzený výsledek zveřejněného zápasu se ve statistikách objevil až po dokončení akce.

## 29. 11. 2026 — P6 výsledkové revize zápasů

- Na Java 17 prošlo úplné `mvnw.cmd -B -ntp verify` se **93 testy** a sestavením JAR. Testcontainers použil PostgreSQL 16. Ověřila se čistá migrace V1–V9 i upgrade V8 → V9 se zachováním historického zápasu a kontrolních součtů V1–V8.
- HTTP testy pokryly odmítnutí předčasného nebo neoprávněného zápisu, zveřejnění skóre bez úniku návrhu do CHILD, neúplnou docházku, ochranu při souběhu, neměnnost snímku, archivovanou opravu ADMIN a anulování. Ověřují také růst výsledkové revize ročníku při potvrzení, dokončení, opravě a anulování a publikaci nových operací v OpenAPI.
- Na Node 24.14.0 prošly ESLint, TypeScript, **109 testů Vitest** a produkční Next.js build.
- Playwright `match-results.spec.ts` prošel na desktopu i mobilu proti skutečnému Spring API a produkčnímu Next standalone. V obou sestavách ověřil zadání částí, odvozené skóre, potvrzení před dokončením akce, opravu s důvodem a čitelnou historii. Každý projekt měl vlastní čistou databázi. Při prvním pokusu test klikl na historii před obnovením po potvrzení. Po doplnění čekání na stav potvrzení prošly oba projekty.
- Prošly kontrola veřejného obsahu, validace hlavní konfigurace Compose a kontrola diffu.
- Databáze ověření byly samostatné dočasné kontejnery PostgreSQL. Provozní obnova zálohy, výpočty statistik a pořadí a veřejné nasazení nejsou předmětem tohoto běhu.

Pro browserovou reprodukci použijte čistou izolovanou PostgreSQL, privátní backendový `CLUB_SETUP_TOKEN` a shodný `E2E_SETUP_TOKEN`. Z `frontend/` nastavte testovací `E2E_BASE_URL` a `E2E_API_URL`, zvolte `E2E_SETUP_PROJECT=desktop` a spusťte `npm run test:e2e -- match-results.spec.ts --project=desktop --workers=1`. Pro mobil použijte novou databázi a `mobile` v obou volbách.

## 10. 12. 2026 — Nominace, docházka a strana hráče v zápase

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 189 testů bez chyb. Nové HTTP scénáře ověřily výběr strany hráče z obou soupisek, povinnou docházku nominovaného, náhradníka se zapsanou přítomností, nenominovaného hráče a dodatečné doplnění hráče před potvrzením výsledku.

## 11. 12. 2026 — Výběr strany při zveřejnění zápasu v UI

- Na Node 24.14.0 prošly frontendový lint, TypeScript, všech 114 testů Vitest a produkční build. Komponentový test ověřil načtení voleb a odeslání vybraného týmu při zveřejnění zápasu. První souběžný běh překročil časový limit v testu soutěží. Úplný opakovaný běh s jedním workerem prošel. Playwright nebyl spuštěn.

## 19. 11. 2026 — formuláře administrace, členství a plánování akcí

- Na větvi `feat/frontend-redesign` prošel produkční Next build, ESLint, TypeScript a **107/107 testů Vitest**. Diff backendu, migrací a konfigurace nasazení je prázdný.
- **9/9 scénářů Playwright** prošlo po opakování dotčené kontroly. Desktop a mobil ověřily přihlášení, výpadek API a průchod od prázdného kalendáře přes založení sezóny, sportu a týmu až po přiřazení hráče, zveřejnění tréninku bez nominace a přečtení oznámení. Dále prošla historie soupisky a zamknutí archivované sezóny na desktopu, rodičovské a dětské účty a správa soutěží na mobilu. Běhy použily samostatné databáze PostgreSQL 16 a současný Spring Boot.
- Lokální ukázka na portu 13000 používá nové sestavení a stávající ukázková data. Přihlášení a čtení kalendáře, detailu tréninku a administrace prošly při 320 a 1280 px.
- Lokální odkazy v návodech a SQL ukázky prošly nad ukázkovou databází v režimu pouze pro čtení. Konfigurace samostatného Compose projektu prošla přes `config --quiet`. Spuštění celého návodu na jiném zařízení v tomto běhu neproběhlo.

## 19. 11. 2026 — přepracování frontendu

- Větev `feat/frontend-redesign` vychází z `46b1ed1`. Kontrola diffu pro backend, migrace a konfiguraci nasazení neukázala žádné změny. Rozsah zahrnuje R01–R06, R10, správní konfiguraci R12–R14 a frontendové požadavky T01, T02 a T11.
- Node 24.14.0. Prošel ESLint, kontrola TypeScriptu, produkční Next build a **107/107 testů Vitest** ve 13 souborech.
- **11/11 scénářů Playwright** prošlo nad skutečným Spring Boot API na Java 17 a samostatnými databázemi PostgreSQL 16. Přihlášení, výpadek API a průchod od založení akce po přečtení oznámení prošly na desktopu i mobilu. Dále prošlo převzetí správy a sporty na mobilu, soupiska na desktopu, rodičovské a dětské účty na mobilu, formáty zápasů na desktopu a soutěžní konfigurace na mobilu. Po posledních úpravách se opakovaly přihlášení, kalendář, sporty a formáty. Testovací databáze vznikala pro každý běh zvlášť.
- V běžící lokální ukázce prošlo přihlášení a načtení přehledu, kalendáře a administrace při 1280 a 320 px. Kalendář a administrace se na obou šířkách vešly bez vodorovného přetečení.
- Prošla kontrola veřejného obsahu a `git diff --check`.

## 12. 12. 2026 — Integrita týmů zápasu (V18)

- Na Java 17 a izolovaném PostgreSQL 16 prošlo 23 testů tříd `MatchEventTeamsMigrationTests` a `EventsTests`. Upgrade z V17 odmítl již nekonzistentní data a po jejich srovnání zachoval stávající zápas. Přímé SQL testy ověřily odmítnutí přidání, smazání i přesunu klubové vazby, běžné změny tréninku a zahození konceptu.
- Dvě transakce pořídily strany zápasu a třetí klubovou vazbu nad stejnou akcí. V obou pořadích commitu databáze odmítla druhý, nekonzistentní zápis.

## 10. 12. 2026 — Uzavření neodehraných akcí a archivace sezóny

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 188 testů bez chyb. Nový HTTP scénář ověřil seznam blokujících akcí, zamítnutí předčasné archivace, důvod a oznámení při pozdním zrušení, ochranu evidované účasti a výsledku i archivaci po uzavření akcí.

## 12. 12. 2026 — Úprava konceptu zápasu

- Cílené Maven `verify` s `EventsTests` na Java 21 a izolovaném PostgreSQL 16 prošlo s 23 testy. Nové HTTP scénáře kontrolují derivaci formátu, obě sady oprávnění, odmítnutí jiného sportu, souběh se zveřejněním a běžnou změnu termínu po zveřejnění.
- Prošly lint, typecheck a původních 115 testů Vitest. Po přidání regresního testu formuláře znovu prošel typecheck a cílené dva testy `EventDetail.test.tsx`.
- Oba nové scénáře změny konceptu prošly také na izolovaném PostgreSQL 16 s migrací V18 z PR #74 přidanou jako samostatná lokace Flyway.

## 19. 11. 2026 — P5 kalendář, účast a sportovní schránka

- Frontend na Node 24.14.0: lint, TypeScript, produkční Next build a 107 testů prošly. Nové testy ověřují pražské časové hranice včetně změny času a aktualizaci schránky po označení oznámení.
- Backend na Java 17: kompilace a 30 unit testů prošly s lokálním Byte Buddy javaagentem. PostgreSQL integrační testy jsou součástí CI a používají samostatný kontejner. Lokální Docker daemon na kontrolu neodpověděl.
- Integrační případy pokrývají čistou migraci a upgrade V7 → V8, scope trenéra, rodiče a dítěte, verze, uzávěrku, nominaci před a po zveřejnění, čtení oznámení, změny členství, docházku a pravidla stran zápasu.
- Prošly kontroly veřejného obsahu, konfigurace všech tří Compose sestav a místní regenerace ER diagramu. Playwright s živou sestavou ani produkční nasazení v tomto běhu neproběhly.

## 10. 11. 2026 — kompatibilita Testcontainers přes dependency management Spring Boot

[První CI PR #27](https://github.com/Dasky02/sport-club-system/actions/runs/42821726828) nad `c4a3a05` skončilo: Backend verify **FAIL**, Frontend checks a Public content and Compose **PASS**. Kompilace backendu prošla, ale Testcontainers 1.20.4 při inicializaci Dockeru poslal API 1.32; runner Ubuntu 26.04 jej odmítl HTTP 400 (minimum 1.40). Maven uvedl 41 testů, 0 assertion failures a 11 errors při startu testovacích tříd; jejich PostgreSQL scénáře se neprovedly. Starší úspěšné CI nad main `0573a6c` běželo na Ubuntu 24.04 s Dockerem 28.0.4. Shellové nastavení API 1.44 z lokálních běhů 6. 11. nebylo součástí repozitáře.

Pokus přidat workaround do CI (`be20f1c`) byl na pokyn uživatele vrácen commitem `a02b4d1`. Konečné řešení odstraňuje ruční override `testcontainers.version=1.20.4` z POM a přebírá verzi **2.0.3** z BOM stávajícího Spring Boot **4.0.3**. Moduly se mění na `testcontainers-junit-jupiter` a `testcontainers-postgresql`; 11 testovacích tříd používá nové `org.testcontainers.postgresql.PostgreSQLContainer` API bez generického parametru. Scénáře, assertions, sessions/CSRF, zámky, migrace ani PostgreSQL image se nemění. Všechny Testcontainers a docker-java závislosti zůstávají pouze v test scope. Nezavádí se ruční pin Docker API, vypínání testů ani změna GitHub Actions; workflow je obsahově shodné s upstream main.

Podklady: [BOM Spring Boot 4.0.3](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.0.3/spring-boot-dependencies-4.0.3.pom), [změny modulů/API Testcontainers 2.0](https://github.com/testcontainers/testcontainers-java/releases/tag/2.0.0), [oprava moderního Docker API v 2.0.2](https://github.com/testcontainers/testcontainers-java/releases/tag/2.0.2) a [fallback pro starší Docker v 2.0.3](https://github.com/testcontainers/testcontainers-java/releases/tag/2.0.3).

Provedené kontroly této změny: Maven dependency tree potvrdil jednotné Testcontainers **2.0.3** a docker-java **3.7.0**, pouze test scope, bez starých modulů; kontrola změn všech 11 testovacích tříd potvrdila pouze mechanickou migraci importu/typu/konstruktoru bez úpravy assertions. Lokálně pod **Temurin Java 17.0.21** prošla kompilace všech 67 produkčních a 21 testovacích souborů a **30/30 unit testů**, 0 failures/errors/skipped (10 tříd ze service/config). Java byla připravena v dočasném adresáři mimo repozitář; globální nastavení se neměnilo a `JAVA_TOOL_OPTIONS` nebylo nastavené. Veřejný obsah a `git diff --check` prošly. Úplné PostgreSQL/migrační testy lokálně neběžely, protože daemon neběží. Běžná klubová DB nebyla čtena ani změněna.

**Nové úplné CI nad opravou `f3101c7`: [běh 42823780617](https://github.com/Dasky02/sport-club-system/actions/runs/42823780617) PASS ve všech třech jobech.** Backend Java 17 / Maven verify: **84/84 PASS**, 0 failures/errors/skipped, včetně všech PostgreSQL/Flyway HTTP a migračních scénářů P1–P4 a spustitelného JAR. Log potvrzuje Testcontainers **2.0.3**, Ubuntu **26.04**, Docker Engine **29.4.2** (server API **1.54**). Frontend checks (lint/typecheck/test/build) a Public content and Compose také **PASS**. Běh používá původní workflow bez JAVA_TOOL_OPTIONS/API pinu. Po změně závislosti se znovu neprováděl Playwright, vizuální kontrola, Docker image build, produkční HTTPS ani provozní restore; dřívější browserová akceptace zůstává historickým důkazem.

## 10. 11. 2026 — zachování rozepsaného ročníku a kontrola mapy testů

Ve větvi `feat/p4-match-formats` nad `8af3a77` opravena ztráta rozepsaného nového ročníku při vytvoření nebo přejmenování soutěže na stejné stránce. Původní `options.reload()` přepnul společný ResourceView do loading stavu a odmountoval editor. Oprava používá vrácené Competition DTO k aktualizaci výběru v lokálním stavu; obnoví pouze seznamy soutěží a ročníků. Zachová vybranou soutěž/sezónu/formát, bodování a hranice skóre, kontumace, kritéria i H2H nastavení. Nezavádí localStorage, produkční mocky, nové závislosti ani změnu API, backendu nebo schématu. Rozsah: R12, konfigurační R13/R14 a T01/T11.

| Kontrola | Skutečný výsledek tohoto běhu |
| --- | --- |
| Reprodukce před opravou | Dva nové komponentové scénáře (create/rename soutěže) selhaly na ztraceném výběru soutěže: očekávané `competition`, skutečně prázdná hodnota. Ostatních sedm scénářů souboru prošlo. |
| Regrese po opravě | Celý `competitions.test.tsx`: **9/9 PASS**. Nové scénáře kontrolují zachování všech výběrů a celé konfigurace, aktualizaci možnosti podle REST odpovědi, následné odeslání původního draftu a CSRF obou mutací. |
| Celá FE sada | Node **24.14.0** z kořenového `.nvmrc`, **103/103 PASS**, 11 souborů, `npm test -- --maxWorkers=1`, žádný skip. Zahrnuje auth/provider/transport a P1–P4 komponentové regrese. |
| FE lint / typy / build | `npm run lint`, `npm run typecheck` a `npm run build`: **PASS**. Produkční Next standalone sestavený. Použité závislosti instalované přes `npm ci`; lockfile nezměněn. Node 24.14.0 připraven pouze v dočasném adresáři mimo repozitář, bez změny globální instalace. |
| Veřejný obsah a dokumentace | `python scripts/check_public_content.py`: **240 souborů PASS**. Ověřeno **58 lokálních odkazů** v nové mapě testů, požadavcích a příručce; všechny cíle existují. `git diff --check`: **PASS**. |
| Compose | Základní, dev i produkční kombinace s `.env.example`: **PASS** přes `config --quiet`. To nevyžaduje běžící daemon ani přístup do DB. |
| Kontrola testů vůči zadání | Vytvořena [mapa implementovaných funkcí a testů](test-coverage.md) pro E0 + P1–P4. Každý uvedený funkční celek má dohledatelné testy; matice rozlišuje backend unit/HTTP/PostgreSQL, FE komponenty/transport a skutečný browser. Není měřením procenta pokrytí ani úplnou akceptací celého zadání. |

**Dnes znovu neprovedeno:** Maven verify, HTTP/PostgreSQL integrační a migrační testy, Playwright proti skutečné sestavě, vizuální kontrola, nové CI, Docker image buildy, HTTPS ani obnova zálohy. Backend a migrace se neměnily; místní výchozí Java je 25 a Docker daemon neběží. Historické backendové/browserové výsledky níže zůstávají pouze historickými důkazy. Běžná klubová DB nebyla čtena ani změněna. Playwright není součástí aktuálního CI workflow; před merge musí projít relevantní CI konkrétního publikovaného commitu. Tento záznam nevytváří commit, push ani PR.

## 6. 11. 2026 — dokončení celého P4 a lokální akceptace

Dokončen celý pracovní balíček **P4 — základ soutěží**, nikoli jen formáty: soutěže, ročníky, přihlášky klubových/externích sezónních týmů, úplné bodování podle výsledku/ukončení a rozsahů skóre, obě soutěžní kontumace, kritéria pořadí včetně H2H politiky, skutečné ADMIN API i UI. Navazuje na R12 a konfigurační části R13/R14/R16, T01–T04/T07/T08/T10/T11/T14 a obecné autorizační hranice. V5/V6 realizují 19 z 38 cílových tabulek. Výsledky, první uzamčení při výsledku a výpočet tabulek/statistik jsou samostatné P5/P6; lokální akceptace P4 neuzavírá E1/E3 ani celý projekt.

| Kontrola | Skutečný finální výsledek |
| --- | --- |
| Backend Java 17 / Maven Wrapper verify | **84/84 PASS**, 0 failures/errors/skipped, nový spustitelný JAR. Včetně všech P1–P3 regresí a dosavadních formátů P4; stejná lokální Java 17.0.21 a testovací Docker API 1.44 jako níže. |
| Nová soutěžní část | **6 HTTP/PostgreSQL + 7 unit validačních + 2 service + 1 migrační scénář PASS.** Uložení obou sportů, stejné scopes items/counts, mutace přihlášek, správné přesné verze, dvě souběžné úpravy s jediným vítězem, rollback pravidel/verze/přihlášky při selhání auditu. Audit přihlášky obsahuje oba klíče vztahu, žádný obsah formuláře. |
| Validace a oprávnění | Odmítnutý cizí sport/sezóna, duplicitní přihláška/ročník, překryv i mezera v bodování a neúplná konfigurace. Včetně inkluzivních hranic až integer max, WON_PARTS, nájezdů s nulovým bonusem, správného vítěze kontumace, H2H bloku a podmínek PART_SCORE. USER/PENDING/anonym a aktivní CHILD nemají správní obsah/podzdroje/counts; CSRF a neměnná DTO pole ověřena. Fresh auth následuje až po klubovém zámku. |
| Migrace a historie | V1–V6 aplikované na čistých PostgreSQL 16. Upgrade V5 → V6 zachoval snapshot všech původních 13 tabulek, identity/BCrypt/setup/past season a již zamčený formát i checksumy V1–V5; po upgradu **19 tabulek**, opakovaný migrate bez DDL. DB EXCLUDE odmítl překryv a guardy odmítly cizí sport, odemčení i změny použitých pravidel/kontumací/kritérií/přihlášek. Použitý ročník chrání i datumové hranice sezóny bez dosavadního týmu. Archivace ponechává čtení. |
| Frontend Node 24.14.0 | **101/101 PASS** přes `npm test -- --maxWorkers=1`, lint/typecheck/produkční build PASS. Skutečné REST/CSRF mutace, atomický create ročníku, zachování dynamických řádků při odebrání/přesunu, přesná velká version, zachování pravidel po 409 a výslovný reload, add/remove přihlášek a read-only archiv. Build používá izolované API `http://localhost:18080/api`. Žádná nová runtime závislost. |
| Browser desktop | Chromium + nový JAR + nový Next production standalone + nová izolovaná DB: **3/3 PASS, žádný skip**. Dva auth/session/výpadek regresní scénáře a celý průchod P4 (`competitions.spec.ts`). |
| Browser mobil | Pixel 7 nad druhou novou DB s nově aplikovanými V1–V6: **3/3 PASS, žádný skip**. Celkem znovu **6/6** browserových scénářů. |
| Vizuální kontrola | Prohlédnuté snímky fotbalového i basketbalového ročníku na desktopu a Pixelu 7 včetně bodování, kontumací, priorit a přihlášek; mobilní výřezy umožnily ověřit čitelnost. Browser výslovně ověřil absenci horizontálního přetékání u obou sportů. |
| Obsah, dokumentace a konfigurace | Veřejný obsah **239 souborů PASS**, lokální souborové odkazy v 15 Markdown dokumentech PASS, základní/dev/produkční Compose konfigurace a `git diff --check` PASS. Stavová matice, plán, API kontrakt, autorizace, DB popis, README a uživatelská příručka odpovídají celému P4. LICENSE/NOTICE a V1–V4 shodné s HEAD, V5 má nadále původní SHA-256 `31E00EC44F61B2358D4E9D0FB8B2ADD5D4E0F122EC5631B7A71DBE0ED74BD291`; V6 `F1B6432C72A68DE16FD37D9D56CE4EEDE3B925514022D3E37B8A9697DD9A16FF`. |

Browserový P4 průchod registruje/onboarduje jednoho ADMIN, převezme testovací klub, skutečnými formuláři založí fotbal a basketbal, sezónu, dva odlišné formáty, čtyři týmy (klub i externí soupeř pro každý sport), soutěže a úplné ročníky. Zadá fotbalové body 3/1/0 a basketbalové 2/1 pro základní dobu i prodloužení, oddělené kontumace 0:3/3:0 a 0:20/20:0, priority i rozdílnou H2H politiku; přihlásí všechny týmy. UI odmítne překryv a zachová rozpracovaný formulář. Dvě skutečné karty vyvolají optimistic konflikt a explicitní reload, přímé HTTP odmítne cizí sport. Archivace zachová oba přihlášené týmy a odstraní správní mutace v UI. Jde o akceptaci konfigurace P4, žádný fiktivní výpočet výsledků.

Reprodukce z `frontend/`: nad **novou izolovanou DB** a odpovídajícím backendem/frontendem nastavte soukromé `CLUB_SETUP_TOKEN`/`E2E_SETUP_TOKEN` a testovací `E2E_BASE_URL`/`E2E_API_URL`; spusťte `E2E_SETUP_PROJECT=desktop npm run test:e2e -- auth.spec.ts competitions.spec.ts --project=desktop --workers=1`. Pro mobil připravte **další novou DB**, restart backendu a `mobile` v obou volbách. Tento setup scénář se nad stejnou DB nekombinuje s `match-formats.spec.ts`, `club-setup.spec.ts`, `roster.spec.ts` ani `guardians.spec.ts`. Každý přebírá nový klub pouze jednou. Běhy použily pouze vlastní zahoditelné kontejnery bez projektových volumes a porty API/frontend 18080/13000; DB port byl náhodný.

Lokální výstupy jsou ignorované `.verification/p4-full-*` a `.verification/p4-competition-*.png`; testovací procesy a kontejnery se po obou průchodech uklidily. Běžná uživatelova DB nebyla čtena ani změněna. Commit/push, GitHub CI tohoto necommitovaného stavu, nové celé Docker image buildy, produkční HTTPS/ACME ani provozní backup/restore neproběhly; před merge musí projít relevantní CI. P5–P9 zůstávají navazující plán.

## 6. 11. 2026 — druhá kontrola P4 před commitem

Znovu zkontrolován celý rozpracovaný průchod formátů zápasu: DTO/REST, transakční zámky a fresh auth, SQL scope seznamu i počtu, migrace a historický guard, skutečný formulář, bezpečné chyby a optimistic konflikty. Refaktor repository sdílí `FROM` i filtr mezi items/count, používá explicitní sloupce a přímý `count(*)` bez poddotazu s celou projekcí. Formulář má synchronní ochranu proti dalšímu submitu během probíhající mutace; po chybě lze požadavek znovu odeslat. API kontrakt, závislosti a V1–V5 se touto druhou kontrolou neměnily.

| Kontrola | Nový výsledek |
| --- | --- |
| Backend Java 17 `./mvnw.cmd -B -ntp verify` | **68 testů PASS**, žádné failures/errors/skips; včetně nového JAR. Použito stejné lokální nastavení Docker API 1.44 jako v prvním ověření níže. |
| Rozšířené HTTP regrese P4 | **8 scénářů PASS**: nově také odmítnutý pokus klienta nastavit identitu/sport/lockedAt, nekanonické a přetékající verze, prázdný filtr a stránka za koncem se správnými counts, auditní rollback vytvoření i úpravy bez dalšího řádku nebo auditu. Původní oprávnění, souběh a historické kontroly zůstaly zelené. |
| Frontend Node 24.14.0 | **94/94 testů PASS** přes `npm test -- --maxWorkers=1`, bez unhandled errors; nově opakovaný submit vytváří pouze jeden požadavek/jeden CSRF fetch a po validační chybě funguje další submit. Lint, typecheck a nový produkční build PASS. |
| Skutečný browser | Znovu **6/6 PASS, žádný skip**: desktop 3/3 a Pixel 7 3/3, každý nad novou izolovanou PostgreSQL 16 DB s V1–V5, skutečným novým JAR a novým Next production standalone buildem. |
| Obsah a konfigurace | Veřejný obsah, lokální Markdown souborové odkazy v 15 dokumentech, základní/dev/produkční Compose konfigurace a `git diff --check` znovu PASS. LICENSE, NOTICE a V1–V4 shodné s HEAD; V5 zdroj a použitý build mají shodný SHA-256. |

První souběžný frontendový běh skončil timeoutem startu tří Vitest workerů při nízké volné paměti; jeho dílčí výsledky se nepočítají jako úspěšné ověření. Celá sada byla následně zopakovaná s jedním workerem a prošla výše uvedenými 94 testy. Produkční konfigurace ani testy kvůli tomu nebyly oslabeny. Lokální logy druhé kontroly jsou ignorované `.verification/p4-review-*`; browserové logy/snímky se obnovily v `.verification/p4-browser-*` a `.verification/p4-*.png`. Nové desktopové i mobilní snímky byly vizuálně zkontrolované a test opět ověřil absenci horizontálního přetékání. Testovací procesy byly ukončené a oba zahoditelné DB kontejnery odstraněné; běžná klubová DB ani projektové volumes nebyly použity. Commit/push, GitHub CI a produkční nasazení nebyly provedeny.

## 6. 11. 2026 — první část P4, izolované lokální ověření

Navázáno na rozpracované změny ve větvi `feat/p4-match-formats` nad `0573a6c`. Uživatel výslovně povolil izolované ověření, čímž pro tyto běhy nahradil omezení ze 4. 11. Běžná klubová DB ani projektové volumes nebyly použity. Rozsah: ADMIN formáty zápasu přes backend a skutečné UI, Flyway V5; dílčí R12/R13/R16 a T01/T03/T04/T07/T08/T10/T11. P4 jako celek ani uvedené požadavky nejsou plně akceptované.

| Kontrola | Výsledek a důkaz |
| --- | --- |
| Backend Java 17, Maven Wrapper `verify` | **PASS: 67 testů, 0 failures, 0 errors, 0 skipped**, včetně balení spustitelného JAR. Java 17.0.21 z lokálních ignorovaných nástrojů, globální Java se neměnila. |
| P4 backend | **7 HTTP + 5 service + 1 migrační test PASS**: oba sporty, stránkování a filtr/count, neplatné kombinace, velké řetězcové verze, konflikt souběžných editorů, auditní rollback, historický guard, ADMIN/USER/PENDING/aktivní CHILD/CSRF a odvolaná ADMIN session. |
| Migrace | Čisté Testcontainers DB aplikovaly V1–V5. Samostatný upgrade V4 → V5 zachoval všechny řádky původních tabulek a jejich migrační checksumy, osoby/UUID/BCrypt hash/setup/hráče/rodičovskou vazbu. Druhý migrate neprovedl žádnou migraci. V1–V4 shodné s HEAD; schéma po V5 má 13 tabulek. Běžná uživatelova DB nebyla kontrolována ani migrována. |
| Frontend Node 24.14.0 | **93/93 testů PASS**, lint, typecheck a produkční build PASS. Ověřen REST+CSRF, přesná version, zachování rozepsaných hodnot, explicitní reload, použitá konfigurace, USER/CHILD brána a přístupná chyba pole sportu. Build použil testovací API URL `http://localhost:18080/api`. |
| Browser desktop + mobil | **6/6 PASS, žádný skip**: na každé ze dvou nových izolovaných PostgreSQL 16 DB auth/session/výpadek a celý P4 průchod přes skutečný JAR + Next production standalone. UI vytvořilo sporty i oba formáty, filtr omezil seznam i count, dvě karty vyvolaly skutečný optimistic konflikt a explicitní reload zachoval/odstranil úpravy podle pokynu. |
| Vizuální kontrola a úklid | Prohlédnuty desktopový i Pixel 7 snímek formulářů; browserový test ověřil absenci horizontálního přetékání. Testovací backend/frontend byly ukončeny a oba zahoditelné DB kontejnery odstraněny bez projektových volumes. Logy/snímky zůstávají ignorované v `.verification/`. |
| Veřejný obsah a dokumentace | Kontrola veřejného obsahu PASS; lokální souborové Markdown odkazy v 15 dokumentech PASS; základní/dev/produkční Compose konfigurace PASS (produkční soubor jako override základního); `git diff --check` PASS. |

První pokusy odhalily chybějící povinná pole v mockovaných JSON chybách a chyby testovacího setupu pro hráče/audit; po opravě jsou výše uvedené finální běhy zelené. Docker Desktop 29.1.3 vyžadoval pro stávající Testcontainers klient explicitní API 1.44 pouze v testovacím shellu (`JAVA_TOOL_OPTIONS=-Dapi.version=1.44`); první pokus bez něj selhal ještě před integračními scénáři. Závislosti byly instalované přes `npm ci`; žádné runtime závislosti se neměnily. Lokální logy a nástroje jsou pouze v ignorované `.verification/`.

Reprodukce browserového průchodu z `frontend/`: nad novou izolovanou DB a sestavou s odpovídajícími `E2E_BASE_URL`, `E2E_API_URL`, soukromým backendovým `CLUB_SETUP_TOKEN` a shodným `E2E_SETUP_TOKEN` spusťte `E2E_SETUP_PROJECT=desktop npm run test:e2e -- auth.spec.ts match-formats.spec.ts --project=desktop --workers=1`. Pro mobil použijte další čistou DB, restart backendu a `mobile` v obou volbách. Každá DB dovolí právě jeden setup scénář; nekombinujte jej nad stejnou DB s `club-setup.spec.ts`, `roster.spec.ts` nebo `guardians.spec.ts`. Lokální běh použil náhodné DB porty a testovací porty API/frontend 18080/13000; připravenost DB se čekala přes TCP `pg_isready` před startem JAR.

Soutěže, ročníky, přihlášky, soutěžní body/kontumace, pořadí, výsledky a automatické uzamčení při prvním výsledku zůstávají navazující prací. Neproběhlo produkční nasazení, HTTPS/ACME, provozní záloha/obnova, nové celé Docker image buildy ani GitHub CI tohoto necommitovaného stavu. Tento záznam nenahrazuje jejich budoucí akceptaci.

## 4. 11. 2026 — rozpracovaná první P4, bez spuštění

Před zahájením práce byl po fetch ověřen čistý main `0573a6c`, shodný s origin/main i upstream/main. Práce vzniká pouze v samostatném sport-club-system ve větvi `feat/p4-match-formats`.

Připravené zdrojové soubory: formáty zápasu service/repository/REST/UI, validační a historická pravidla, neaplikovaný návrh V5. Migrační návaznost na skutečnou uživatelovu DB je otevřená do vyjasnění jejího fyzického stavu. Připravené testy zahrnují konfiguraci dvou sportů, neplatné kombinace, přesné verze, souběžné editory, uzamčená pravidla, auditní rollback, HTTP ADMIN/USER/PENDING/CSRF a UI konflikty/CHILD bránu. **Žádný z těchto testů nebyl spuštěn.**

Na výslovný pokyn uživatele po zákazu nebyl spuštěn Docker/container, databáze, aplikace, Maven/npm kontroly, testy, build ani validační skripty. Před tímto pokynem proběhl pouze dotaz na verzi již běžícího Docker daemonu a příprava lokálních nástrojů mimo repozitář, bez startu sestavy. Neproběhla DB migrace ani browserová akceptace. Tato sekce není úspěšným ověřením P4; historické výsledky níže platí pouze pro tehdejší dodávky.

Historické ověření E0 z 5. 10. 2026 nad novým samostatným `sport-club-system`, odvozeným ze šablony commit 32dded5e33b83f038655199eb81044fa3d4c66a8. Výchozí stav a chyby před úpravami jsou v [baseline](baseline.md). Aktuální ověření P1 z 27. 10. 2026 je na konci dokumentu; starší výsledky nejsou automaticky důkazem nové verze.

## Provedené kontroly E0 — 5. 10. 2026

| Kontrola | Výsledek a důkaz |
| --- | --- |
| Backend Java 17 / Maven Wrapper verify | **PASS: 9 testů, 0 failures, 0 errors, 0 skipped**; unit testy UserService/InfoService a HTTP integrační testy nad čerstvým PostgreSQL 16 Testcontainerem. |
| Migrace a schéma | Flyway V1 vytvoří users, Hibernate validate projde; ověřeno v integračním testu i v čistém volume celé Compose sestavy. |
| Autentizace a role | Registrace vždy USER i při zaslaném role=ADMIN; BCrypt hash bez hesla v odpovědi; login/me/nový HTTP klient s původní cookie; bez HTTP Basic. |
| CSRF a session | Mutace bez tokenu odmítnuty; login změní session ID a zruší starý token; logout invaliduje session a cookie na Path=/api; stará cookie neumožní me. |
| Validace BCrypt | Unicode heslo překračující 72 UTF-8 bajtů vrací 400 VALIDATION_ERROR a nevytvoří účet; frontend limit také kontroluje. |
| Security a CORS | JSON 401/403 i ve filtrech včetně odmítnutého CORS preflight a GET; skutečný context-path /api; localhost:3000 s credentials a X-CSRF-TOKEN povolen, cizí origin odmítnut. |
| Info, health a OpenAPI | Všechny info endpointy veřejně dostupné; minimální health jen status, metrics chráněné; springdoc 3.0.3 runtime; classpath VERSION=0.1.0 v JAR. |
| Frontend | npm ci, lint, typecheck, build **PASS**; **16/16 unit a integračních testů PASS** (API/CSRF, AuthProvider, formulář a dashboard, chyby a opožděné odpovědi). |
| Docker obrazy a celá sestava | Backend i Next.js standalone sestavené; DB/backend/frontend běží **healthy**. Runtime /api/info/version vrací 0.1.0 bez souboru VERSION vedle JAR. |
| Browser HTTP | Playwright Chromium: **4/4 PASS**, desktop a Pixel 7; skutečné API, registrace, chybné i správné přihlášení, session refresh, logout a výpadek API/retry. |
| Browser lokální HTTPS | Izolovaný Caddy s interním certifikátem: **4/4 PASS**, stejný tok na desktopu/mobilu, cookie HttpOnly/Secure/SameSite=Lax/Path=/api. curl s explicitní testovací CA ověřil certifikát a hostname. Browser pro lokální interní CA použil ignoreHTTPSErrors; systémová důvěra certifikátů se neměnila. |
| Vizuální/responzivní kontrola | Zkontrolované desktopové a mobilní screenshoty úvodu; dashboard E2E ověřuje žádný horizontální overflow. |
| Compose a CI syntax | Všechny tři verzované Compose konfigurace validní; YAML a actionlint 1.7.12 kontrola workflow **PASS**. |
| Veřejný obsah a původ | Vyloučeny skutečné source .env, .git historie, build outputs a keys. scripts/check_public_content.py ověřuje verzované/neignorované soubory a známé credential patterny bez výpisu hodnot. LICENSE shodná byte-for-byte, kontrolní hashe všech sledovaných souborů původního místního template shodné. |

Testcontainers na macOS použil Docker socket `unix://$HOME/.docker/run/docker.sock`; Docker 28.5.1, Compose 2.40.2. Node 24.14.0 je shodný lokálně, v CI i Dockerfile. Není použit žádný produkční default účet.

## 12. 12. 2026 — Soutěžní průchod fotbalu a basketbalu

- Playwright `two-sport-competition-flow.spec.ts` prošel na desktopu i v mobilním rozměru. Každý běh použil vlastní novou PostgreSQL 16, skutečné Spring API a produkční Next.js. Prošly také lint a typecheck.
- Jeden klub v každém běhu nastavil dva sporty s odlišnými formáty, bodováním a statistikami. Trenér zveřejnil soutěžní zápasy a nominaci, hráč zapsal dostupnost a trenér zapsal nastoupení, potvrdil a opravil výsledek. REST kontroly ověřily přepočet tabulek a hráčských i týmových statistik. Browser zobrazil obě tabulky a hráčské statistiky po archivaci.
- Reprodukce z `frontend/`: připravte novou izolovanou DB, nastavte `E2E_BASE_URL`, `E2E_API_URL` a shodný soukromý instalační token v backendu a `E2E_SETUP_TOKEN`. Pro desktop spusťte `npm run test:e2e -- two-sport-competition-flow.spec.ts --project=desktop --workers=1`. Pro mobil použijte další čistou DB a nastavte `E2E_SETUP_PROJECT=mobile` i `--project=mobile`.

## Browserové testy zopakovat

Po `docker compose up --build -d --wait` z kořene:

```sh
cd frontend
npm ci
npx playwright install chromium
npm run test:e2e
```

Testy vytvářejí jedinečné smyšlené účty; spouštějte je nad vývojovým prostředím. Výstupy jsou ignorované v `.verification/e2e`. E2E test config dovoluje změnit E2E_BASE_URL a E2E_API_URL pro vlastní testovací nasazení. Ověření skutečného veřejného certifikátu nepoužívá ignoreHTTPSErrors.

## Známé limity a neprovedené kontroly

- **Produkční npm audit: 0 známých zranitelností. Celý audit: 5 high položek v dev řetězci Next ESLint → braces**, jedna neopravená chyba se závislými balíčky. Advisory a řetězec jsou v [frontend README](../frontend/README.md). Není to čistý audit všech závislostí; prod standalone tento řetězec neobsahuje.
- **GitHub CI spuštěno při publikaci** do [Dasky02/sport-club-system](https://github.com/Dasky02/sport-club-system); aktuální stav jednotlivých commitů je v [Actions](https://github.com/Dasky02/sport-club-system/actions/workflows/ci.yml). Místní kontroly odpovídající CI a syntaktický actionlint prošly. **Release a GHCR dosud nespouštěny**: publikování zdrojového repozitáře nevydalo release ani nenahrálo images.
- **Veřejné produkční HTTPS/ACME nasazení s vlastní doménou neproběhlo.** HTTPS je konfigurované a lokálně ověřené, nikoli živě veřejně nasazené. Produkční DNS/porty/certifikát a cookies tým ověří dle [deployment](deployment.md).
- **Záloha/obnova nebyla provozně provedena.** Postup je dokumentovaný, finální akceptace musí ověřit obnovitelnost skutečné zálohy.
- **P1–P3 dodávají identitu, týmový a rodičovský základ, podrobné datované výsledky jsou níže.** Události/účast, soutěže, statistiky, finance, notifikace, messaging a výsledková historie stále vyžadují navazující implementaci. Samotné založení sportů není akceptace jejich výsledkových scénářů. Přehled v [requirements](requirements.md) a [roadmap](roadmap.md).
- Statický credential check je kontrola známých patternů a souborů, ne záruka neexistence libovolné tajné hodnoty. Před veřejným publikováním byl finální Git obsah zkontrolovaný; žádné skutečné env hodnoty se do repozitáře nepřevzaly. Kontrola se opakuje v CI.

Nový [veřejný repozitář](https://github.com/Dasky02/sport-club-system) byl vytvořen a nahrán po kontrole obsahu na výslovnou žádost uživatele. GitHub uvádí PUBLIC, isFork=false a výchozí větev main; historie začíná vlastním root commitem. Původní privátní template nebyl cílem žádné write operace.

## Kontrola přípravy implementace — 27. 10. 2026

Nad výchozím `main` `c0b52d6` byl doplněn [pracovní plán](implementation-plan.md), [plánovaný API kontrakt](api-contract.md) a [pokyny pro navazující práci](../AGENTS.md). Doménové SQL/API/UI se touto změnou neimplementují. Předchozí výsledky z 5. 10. nejsou novým testem této přípravy.

- **PASS:** kontrola veřejného obsahu nad 108 verzovanými/neignorovanými soubory, kontrola lokálních Markdown odkazů, čtyř JSON příkladů API a whitespace v upravené dokumentaci.
- **PASS:** porovnání migračního plánu s DBML pokrývá všech 38 tabulek právě jednou. Prověřeny závislosti fee tabulek před notifikacemi a dodatečného vytvoření cyklického FK aktivní výsledkové revize. Jde o kontrolu návrhu, nikoli provedenou migraci.
- **Ověřeno prostředí:** dostupná Java 17.0.15 a Maven Wrapper 3.9.12; výchozí shell má Java 25.0.2, proto je nutná volba JDK 17 pro projekt. Node 24.14.0, npm 11.15.0, Python 3.12.5, běžící Docker daemon 28.5.1. PostgreSQL image nebyla v lokální cache; stav běžící aplikace ani vývojové DB tato kontrola nepotvrzuje.
- **Neprovedeno v této změně:** nové backend/frontend testy, browserové průchody, audit závislostí, produkční nasazení a restore. Změněna je pouze dokumentace; před prvním implementačním balíčkem se obnoví technický baseline podle pracovního plánu.

## 12. 12. 2026 — Jednotná validace nových hesel (#39)

- Cílené unit a HTTP testy ověřily minimum v Unicode znacích, hranici BCrypt, registraci, založení účtu, reset a lokální obnovu správce. Zahrnují pole chyb, zachování aktivní relace po odmítnutí resetu, zneplatnění po úspěšném resetu a přihlášení s historicky platným heslem. HTTP běželo na Java 17 a izolovaném PostgreSQL 16.
- Prošly cílené testy obou dotčených formulářů ve Vitest na Node 24.11.0. Předepsaný Node 24.14.0 používá GitHub CI.

## 10. 12. 2026 — Obnova hesla člena a jediného správce

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 189 testů bez chyb. HTTP testy ověřily roli správce, CSRF, limity hesla, odvolání relace a zachování pravidel CHILD. Provozní obnova byla testována nad stejnou izolovanou databází. Spuštění zabaleného příkazu bez terminálu a s nadbytečným argumentem skončilo kódem 1 před startem aplikace.

## Implementace a ověření P1 — 27. 10. 2026

Lokální větev `feat/identity-and-club-setup`, výchozí `main` `c0b52d6`. Dodané skutečné funkce: V2 identity/klub/audit/sporty, vlastní onboarding, USER/ADMIN a STANDARD/CHILD datový základ, aktuální serverový kontext, jednorázový setup a administrátorská správa sportů. CHILD je do doplnění hráčských a rodičovských vazeb zablokovaný; P1 ještě nedodává P2/P3 ani celou E1.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Výchozí baseline před implementací | Maven verify **9/9 PASS**, frontend lint/typecheck a **16/16 testů PASS**. |
| Finální backend | Java 17 / `./mvnw -B -ntp verify`: **25 testů PASS**, 0 failures, 0 errors, 0 skipped. Šest unit testů a 19 integračních/upgrade scénářů. Výstupní JAR sestaven. |
| Upgrade V1 → V2 | Skutečná V1 fixture se všemi pěti původními rolemi: zachována všechna UUID, hashe a časy. COACH/PLAYER/PARENT přejdou na USER bez domyšlených osob/vztahů. Existující nejstarší ADMIN zůstane a uzavře setup s auditem; bez ADMIN migrace nikoho nepovýší. V1 soubor se nezměnil. |
| Autorizace a souběh | PENDING omezený na vlastní onboarding/kontext; role a enabled aktuální i se starou session. CHILD/deaktivovaný/smazaný účet odmítnut. Dva setupy mají právě jednoho vítěze, souběžný onboarding nevytvoří osiřelou osobu. Service po čekání na klubový zámek znovu odmítne odebraného ADMIN. Requestové security contexty nesdílejí mutovanou session instanci. |
| Setup, validace a sporty | Chybný token nic nezmění; prázdná konfigurace vrátí nedostupný setup; opakování po úspěchu odmítnuto. Strukturované chyby bez vstupních tajných hodnot. Fotbal a basketbal vytvořeny přes stejné API, stránkování, stabilní kód, přejmenování a deaktivace; běžný účet nemá přístup. Chybějící CSRF odmítnut, nepovolený DELETE vrátí 405 bez smazání. |
| Finální frontend | **47/47 testů PASS**, lint/typecheck/build **PASS**. Testy zahrnují skutečný API transport s HTTP mockem, osobu, setup, nezapisování tokenu do storage, obnovu role/kontextu, auth race, chyby a sportovní formuláře. Partial PATCH mění pouze požadované pole; deaktivace ze staré karty nepřepíše cizí přejmenování. |
| Browser desktop | Chromium proti skutečnému JAR a produkčnímu Next standalone, PostgreSQL 16: **3/3 PASS**. Auth/session/logout, odlišení výpadku, celý P1 průchod včetně chybného/opakovaného setupu a přejmenování/deaktivace. |
| Browser mobil | Pixel 7, nezávislá čistá testovací DB se znovu provedenou V1/V2: **3/3 PASS**, stejné scénáře. Celkem desktop+mobil **6/6**, žádný přeskočený scénář. |
| Vizuální kontrola | Prohlédnuty desktopový a mobilní screenshot správy sportů; čitelné formuláře/karty a ověřená absence horizontálního přetékání. |
| Konfigurace a obsah | Všechny tři Compose konfigurace validní s `.env.example`; kontrola veřejného obsahu a `git diff --check` prošly. Token je jen soukromý backend env, nemá výchozí hodnotu a neposílá se do frontend buildu. |

Browserové ověření použilo pouze vytvořenou zahoditelnou DB na portu 15432, backend 18080 a frontend 13000; běžná vývojová data nebyla resetována. Frontend byl sestaven s testovací veřejnou URL `http://localhost:18080/api`. Pro obvyklý vývoj/build použijte vlastní `NEXT_PUBLIC_API_URL` podle README. Testovací přihlašovací údaje nebyly produkční a nejsou seedem aplikace. Lokální logy/screenshoty jsou ignorované v `.verification/`.

Reprodukce P1 browserového scénáře: nad **samostatnou novou testovací DB** nakonfigurujte backendový `CLUB_SETUP_TOKEN`, spusťte odpovídající frontend/backend a nastavte tutéž hodnotu jako soukromý `E2E_SETUP_TOKEN` jen v shellu testovacího procesu. Dále:

```sh
cd frontend
E2E_SETUP_PROJECT=desktop npm run test:e2e -- auth.spec.ts club-setup.spec.ts --project=desktop
```

Mobilní průchod spusťte až nad další čistou izolovanou DB/restartovaným backendem:

```sh
E2E_SETUP_PROJECT=mobile npm run test:e2e -- auth.spec.ts club-setup.spec.ts --project=mobile
```

Pro jiné porty přidejte `E2E_BASE_URL` a `E2E_API_URL`. Token nikdy nepatří do `NEXT_PUBLIC_*`, URL ani sdíleného příkazu s jeho hodnotou. Bez explicitního testovacího tokenu je jednorázový P1 scénář přeskočen; obyčejné auth scénáře běží dál. Tyto testy se nepouštějí nad živým klubem a běžná data se kvůli nim nemažou.

**Neprovedeno pro P1:** nové sestavení celých Docker images, nové HTTPS/ACME ověření, veřejné nasazení, provozní restore, nový audit závislostí a GitHub CI této lokální větve. Produkční runtime byl ověřen jako sestavený JAR + Next standalone, Compose jako konfigurace. Staré HTTPS ověření E0 zůstává historickým výsledkem. Žádný plánovaný týmový, finanční nebo sportovní výsledkový scénář se tímto neoznačuje za hotový.


## 12. 12. 2026 — Převod klubového týmu do nové sezóny

- Cílené Maven `verify` s `TeamsAndMembershipsTests` na Java 21 a izolovaném PostgreSQL 16 prošlo s 11 testy. Nový průchod ověřuje archivovaný zdroj, filtr intervalů, rozsah ADMIN, odmítnutí duplicit, rollback zápisu členství i opakování.
- Prošly lint, typecheck a 116 testů Vitest. Komponentový test ověřuje odeslání jen vybraných hráčů a trenérů a odkaz na novou soupisku.

## Publikace P1 a ověření P2 — 27. 10. 2026

P1 commit `192dd6a` je publikovaný v [PR #23](https://github.com/Dasky02/sport-club-system/pull/23), základ `main` `c0b52d6`. GitHub CI tohoto PR má tři úspěšné joby: Backend verify, Frontend checks, Public content and Compose ([běh](https://github.com/Dasky02/sport-club-system/actions/runs/40494184203)). PR nebyl automaticky sloučen. P2 je na samostatné větvi `feat/teams-and-memberships` nad P1, bez změny zdrojového template.

P2 dodává V3 a skutečné sezóny, vlastní i externí týmy, sezónní názvy, ADMIN osoby/offline hráče, intervalová hráčská a trenérská členství, self-coach a scoped soupisky/historii. Pokrývá týmový rozsah R01, část R02/R12/R16, T01–T04/T07–T11 a U06/U08/U11. Neuzavírá celou E1. `guardian_links` je jen DB příprava P3; CHILD je stále blokovaný, rodičovské a finanční schopnosti nejsou dostupné.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Backend Java 17 / Maven verify | **40/40 PASS**, 0 failures/errors/skipped. Včetně všech P1 regresí, 8 P2 HTTP/PostgreSQL scénářů, 6 unit scénářů nové služby a samostatného V2→V3 migračního testu. JAR sestaven; po textové aktualizaci info resources znovu package se skipTests, obsah resources porovnán byte-for-byte. |
| Upgrade a integrita | V2→V3 zachová UUID/osoby/BCrypt/admin setup/audit/sporty, nevytvoří smyšlené hráče. Skutečné PostgreSQL 16 provede V1–V3 a btree_gist, celkem 12 tabulek. Překryv stejné dvojice odmítá EXCLUDE (23P01), sousední intervaly i souběh v jiném týmu projdou. V1/V2 zůstávají beze změny. |
| Oprávnění a souběh | Negativní scoped detail/list/count, minimální DTO i pro ADMIN, konec a budoucí začátek vztahu, revokace při staré session, archivovaný read/write, souběžné členství a atomický rollback osoby/hráče. Jednotný datumový snapshot rosteru/historie ověřen dvěma testy přes pražskou půlnoc. |
| Frontend | **64/64 PASS**, lint/typecheck/build PASS. P2 přidává 17 transportních/komponentových/unit scénářů: přístupové brány, sezóna/archiv, atomický hráč, výslovná existující osoba, konflikt bez retry/ztráty formuláře, minimální roster, intervaly, pozdní odpovědi a načtení výběrů přes první stovku. |
| Browser desktop | Chromium, skutečný JAR + Next production standalone + izolovaný PostgreSQL 16: **3/3 PASS**, 0 skipped. Dva původní auth/session/výpadek scénáře a nový úplný P1/P2 průchod. |
| Browser mobil | Pixel 7 nad další čistou testovací DB se znovu aplikovanými V1–V3: **3/3 PASS**, 0 skipped. Celkem desktop+mobil **6/6 PASS**. |
| P2 průchod | Registrace → osoba → jednorázový setup → fotbal+basketbal → sezóna a oba týmy → dva hráči bez účtů/rodičů → jediný ADMIN trenérem obou → přejmenování základního týmu zachová sezónní název → ukončení/přestup/historie → historická soupiska → archiv blokuje mutaci a ponechá read. JSON rosteru ani základního player detailu nemá kontakty/DOB. |
| Vizuální kontrola | Prohlédnuty desktopový a Pixel 7 screenshot soupisky. Čitelné karty a ovládání, testovaná absence horizontálního přetékání. |
| Konfigurace a obsah | Všechny tři Compose konfigurace PASS. Veřejný obsah PASS; lokální Markdown odkazy, 5 JSON příkladů, 38 cílových/12 migrovaných tabulek a git diff --check PASS. Byte-for-byte V1/V2 zachované. |

Běhy používaly pouze vlastní zahoditelný container/DB bez projektu volumes: DB 15432, API 18080, standalone 13000. Ostatní data se neresetovala. Výstupy jsou ignorované v `.verification/`; přihlašovací údaje jsou smyšlené, žádný produkční seed. Pro reprodukci nastavte soukromý backendový CLUB_SETUP_TOKEN a stejný E2E_SETUP_TOKEN jen pro testovací proces a vyberte jeden setup scénář:

```sh
# frontend/; samostatná čistá testovací DB pro každý projekt
E2E_SETUP_PROJECT=desktop npm run test:e2e -- auth.spec.ts roster.spec.ts --project=desktop
# po přípravě druhé čisté izolované DB a restartu backendu
E2E_SETUP_PROJECT=mobile npm run test:e2e -- auth.spec.ts roster.spec.ts --project=mobile
```

Pro jiné porty nastavte E2E_BASE_URL/E2E_API_URL; frontend build musí mít odpovídající NEXT_PUBLIC_API_URL. Token nikdy do veřejné proměnné/URL nebo příkazu s jeho skutečnou hodnotou. `roster.spec.ts` a `club-setup.spec.ts` nepouštějte se setup tokenem nad stejnou DB současně: oba vyžadují nedokončený klub. Bez tokenu se tyto opt-in scénáře přeskočí; obyčejné auth testy běží dál.

**Neprovedeno pro P2:** GitHub CI nové P2 větve, nové Docker image buildy, nové HTTPS/ACME ověření, veřejné nasazení, provozní restore a nový audit závislostí. P1 CI výsledek není CI důkaz P2. Historie výsledků/statistik, rodičovský průchod a CHILD akceptace čekají na navazující implementaci; samotný DB základ tyto požadavky nesplňuje.


## 10. 12. 2026 — Ověřené propojení účtu s existujícím hráčem

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 188 testů bez chyb. HTTP scénáře pokryly podání a stažení žádosti, zamítnutí, odmítnutí neoprávněného provozu, zachování identity hráče a členství po potvrzení i trvalé odvolání staré session.

## Dokončení P3 a sloučení P1 — 28. 10. 2026

Na výslovnou žádost uživatele byl [PR #23](https://github.com/Dasky02/sport-club-system/pull/23) sloučen do main merge commitem `d7add37`. Jeho tři CI kontroly byly úspěšné a následný [běh nad main](https://github.com/Dasky02/sport-club-system/actions/runs/40588664240) také skončil úspěšně. Navazující větev `feat/guardians-and-child-accounts` zachovává P2 `cf4f6a7` a doplňuje P3; nové předání proto zahrnuje P2/P3 nad sloučeným P1.

P3 skutečně dodává správu účtů na ověřených osobách, person-link neúplného účtu, role/typ/přístup/aktivaci s odůvodněním, guardian grant/revoke, Moje děti a omezené CHILD přihlášení se sportovním čtením. Rozšiřuje R02, T10, U06/U12 a přístupové A04/A16/A20/A23–A27 v rozsahu existujících funkcí. Příspěvky, notifikace, události, výsledky a komunikace stále nejsou implementované; jejich deny testy pro dítě nejsou funkční akceptací těchto domén.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Backend Java 17, Maven verify | **54/54 PASS**, 0 failures/errors/skipped. Oproti P2 devět nových skutečných HTTP/PostgreSQL scénářů, čtyři unit testy child policy a bezpečné obnovy vlastní session a jeden upgrade V3→V4. Zachované P1/P2 regrese. Po aktualizaci textových resources znovu package se skipTests; všech devět resources v JAR porovnáno byte-for-byte. |
| Migrace V3→V4 | Zachována UUID, osoby, BCrypt, setup, sporty, tým a členství. Unsupported legacy CHILD je zakázán bez vymyšlené osoby. V4 přidává auth_revision/guardy, stále 12 tabulek. Ověřena trvalá změna revize po odvolání a reaktivaci, regrant/povolení rodiče dítě samo nezapnou; self guardian a přepojení identity DB odmítá. V1/V2/V3 beze změny. |
| Oprávnění a transakce | Dva rodiče/dvě děti, scoped seznamy i counts a cizí detail, parent history vs current team. CHILD bez profilu/aktivního rodiče nelze aktivovat; žádný ADMIN/coach/guardian a žádné samoobslužné změny osoby. Poslední enabled STANDARD COMPLETE ADMIN chráněn v souběhu. Ověřen rollback při selhání auditu. |
| Sessions a finanční hranice | Nepoužitá stará cookie po disable→re-enable/aktivaci zůstává odvolaná. Aktuální revision se kontroluje i po čekání na zámek. Vlastní onboarding/setup přijmou jen očekávanou revizi +1. Child allowlist odmítá přímé fee/payment/export/notifikační cesty včetně count/read; finanční služby ještě neexistují. |
| Frontend | **85/85 PASS**, lint/typecheck a produkční build PASS s testovací API URL 18080. Reálné clients/formuláře, reason a potvrzení změn, vymazání prvního hesla ihned při odeslání i chybě, ochrana citlivých requests, vlastní CHILD read, parent profil/history, pozdní session/zdrojové odpovědi. Žádné nové runtime závislosti. |
| Browser P3 desktop | Chromium + skutečný JAR/Next production standalone/PostgreSQL16: **3/3 PASS**, žádný skip. Auth/session/výpadek a úplný P1/P3 průchod. |
| Browser P3 mobil | Pixel7, druhá čistá izolovaná DB se znovu provedenými V1–V4: **3/3 PASS**, žádný skip. Celkem P3 **6/6**. |
| Browser P2 regrese | Po finálním buildu další čistá DB, desktop auth + celý původní P2 průchod obou sportů, offline hráčů, trenéra, přestupu, historie a archivu: **3/3 PASS**. Celkem v dokončení P3 **9/9 browserových scénářů**. |
| Vizuální a návrhová kontrola | Prohlédnuty desktopové i mobilní Moje děti a CHILD soupiska, absence horizontálního přetékání ověřena. Aktualizované DBML parse/export PASS: 38 cílových tabulek a 76 vztahů; ERD obnoven lokálně a users/auth_revision vizuálně zkontrolován. |
| Konfigurace a veřejný obsah | Všechny tři Compose konfigurace PASS, kontrola veřejného obsahu a git diff --check PASS. Lokální Markdown odkazy a JSON příklady validní; V1–V3 byte-for-byte shodné s P2. |

P3 browserový průchod vytvoří dva rodiče a dva hráče se samostatnými účty přes skutečné formuláře, odmítne předčasnou CHILD aktivaci, schválí tři vazby, aktivuje účty a ověří oddělené parent/child scopes i přímé zákazy. Odvolání jedné ze dvou vazeb přístup dítěte zachová; poslední účet zakáže. Nové schválení vyžaduje ruční aktivaci, původní cookie nepoužitá během zákazu se neobnoví. Zákaz posledního rodiče zakáže oba potomky; jeho nové povolení děti neaktivuje. Ověřena ochrana posledního ADMIN.

Testy čekají na dokončení vlastní onboarding/setup POST odpovědi před ověřením session, stejně jako skutečné UI. Souběžný starý request v jiné kartě během bezpečnostní změny může skončit 401; session se neobnovuje převzetím pozdější správní revize. Původní P1 očekávání souběžného onboardingu nyní připouští bezpečné 401 i konflikt, stále vznikne právě jedna osoba.

Reprodukce: nad vlastní novou testovací DB nastavte soukromý backend CLUB_SETUP_TOKEN a shodný E2E_SETUP_TOKEN pouze pro testovací proces. Vyberte právě jeden setup scénář nad každou DB:

```sh
# frontend/; odpovídající E2E_BASE_URL/E2E_API_URL a frontend build
E2E_SETUP_PROJECT=desktop npm run test:e2e -- auth.spec.ts guardians.spec.ts --project=desktop
# druhá nová izolovaná DB a restart backendu
E2E_SETUP_PROJECT=mobile npm run test:e2e -- auth.spec.ts guardians.spec.ts --project=mobile
```

`club-setup.spec.ts`, `roster.spec.ts` a `guardians.spec.ts` každý přebírá první správu klubu. Nepouštějte je se setup tokenem zároveň nad stejnou DB; zvolte jeden. Regresi rosteru spusťte nad další čistou testovací DB. Běžná klubová data se kvůli testům nemažou. Lokální běhy používaly výhradně vlastní zahoditelný container bez projektových volumes (15432/18080/13000); soukromá konfigurace není verzovaná a po ověření je odstraněna.

**Neprovedeno pro P3:** nové celé Docker image buildy, nové HTTPS/ACME nasazení, provozní restore nebo nový audit závislostí. Ověřen byl JAR + produkční Next standalone; Compose jako konfigurace. Tento lokální záznam vzniká před publikací PR; aktuální GitHub CI posuzujte podle konkrétního head commitu v PR/Actions. Budoucí domény P4–P9 nejsou tímto dokončené.

## 10. 12. 2026 — Odvození týmů a formátu zápasu

- `mvnw.cmd -o -B -ntp verify` na Temurin 17.0.21 s izolovaným PostgreSQL 16 přes Testcontainers sestavilo JAR a spustilo všech 189 testů bez chyb a přeskočení. Dva nové HTTP případy ověřují zkrácený i původní požadavek, nepřihlášeného soupeře, rozporné údaje, povinný formát přátelského zápasu a omezení trenéra při odvození klubových stran.

## 24. 12. 2026 – úpravy po c8e2ef0

- Izolovaný PostgreSQL přes Testcontainers. Po opravě telefonního údaje ve fixture prošlo 32 testů ConversationTests, ConversationUpgradeTests, TeamsAndMembershipsTests a IdentityAndClubSetupTests. EventsTests prošly ve 29 případech. Po doplnění limitu smazání a statistik následovaly cílené běhy (2 a 4 testy včetně opakovaných případů).
- Frontend po opravě 403 a očekávání normalizovaného čísla prošel 160 testy. Po posledních úpravách prošlo 18 testů p2 a 4 testy schránky, typecheck a lint. Prošly také kontrola veřejného obsahu, Compose config, kompilace demo.py a git diff --check.
- Chromium pořídilo snímky z vývojového UI proti izolovanému demu. Pro snímky se změnila jména v odpovědích a údaj o období pocházel ze soupisky staršího API. Nové API ověřily integrační testy. Celé E2E, produkční sestavení a nasazení neproběhly.

## 24. 12. 2026 – názvy rozhovorů a náhled oznámení

Po V22 prošlo 12 testů ConversationTests a ConversationUpgradeTests, 38 testů p1 a p2, typecheck, lint a sestavení obou obrazů. Po nasazení V23 na lokální demo byly obě služby zdravé. Chromium ověřilo přihlášení a editor s lokálně podloženým textem na šířkách 320 a 1280 px včetně porovnání a zahození změn. U staršího rozhovoru ze soupisky ověřilo jméno druhého účastníka a iniciály. Testovací oznámení se veřejně nepublikovalo.

## 24. 12. 2026 – samostatný editor oznámení

Prošlo 20 testů p1, lint a sestavení frontendu. Po nasazení do lokálního dema Chromium ověřilo odkaz z přehledu, rozestupy panelů, porovnání a zahození návrhu na šířkách 320, 768 a 1498 px. Ukázkový text byl podložen pouze v prohlížeči.

## 24. 12. 2026 – odvolání mazání a chybové stránky

Prošlo 25 cílených testů frontendu a následně všech 5 testů oznámení, lint, typová kontrola a sestavení frontendu. Chromium po nasazení na lokální demo ověřilo na šířkách 360 a 1280 px dva nezávislé odpočty, zmenšování výplně tlačítka, přečtení třetí položky a načtení ilustrace na stránce 403. Požadavky schránky byly v prohlížeči podložené testovacími daty.

## 24. 12. 2026 – telefon a dokončení profilu

Prošlo 23 testů backendu včetně přímých HTTP a SQL kontrol, po opakování kvůli časovému limitu testu správy sportů všech 56 testů p1–p3, lint a sestavení obou obrazů včetně typové kontroly. Na lokálním demu po V24 bylo omezení persons_phone_format plně validované a zůstalo 87 telefonů. Chromium ověřilo šířky 360, 960 a 1498 px, zarovnání polí, otevření nápovědy, odmítnutí krátkého čísla před odesláním a shodný výstup tří zápisů. POST profilu zachytil test bez uložení.

## 24. 12. 2026 – propojení profilu, obrázky nápovědy a stavy příspěvků

Prošlo 35 cílených testů frontendu, lint a sestavení. Po nasazení do lokálního dema Chromium na 360 a 1498 px naměřilo mezeru 13,6 px mezi popisem a tlačítkem žádosti. Zvětšení obrázku ponechalo jednu kartu, fungovalo zavření klávesou Escape i tlačítkem a návrat fokusu. Na 1498 px se u kopií prvků seznamu a detailu shodovaly vypočtené barvy všech čtyř stavů bez změny plateb.

## 25. 12. 2026 – ročníky, rozcestníky nápovědy a veřejné snímky

Prošlo 49 cílených testů frontendu, lint, typová kontrola a sestavení. Po nasazení frontendu do lokálního dema Chromium na šířkách 360 a 1440 px ověřilo načtení 14 snímků, vodorovný posun, zvětšení, odkazy do podkapitol a načtení pravidel bez uložení. První kontrola předpokládala tři body za výhru i u ročníku s nulovými body. Opakování porovnalo hodnoty a formát u všech tří zdrojů s jejich API.

Snímky pocházejí z portálu s fiktivními daty upravenými pouze pro prohlížeč. Kontrola zahrnovala text před pořízením snímků a vizuální přehled všech obrázků. Zkontrolováno sedm odkazů na konkrétní části nápovědy a 60 různých křestních jmen a příjmení v generátoru. Nový kompletní export databáze ani celá sada E2E se nespouštěly.
