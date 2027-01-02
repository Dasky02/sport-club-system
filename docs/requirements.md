# Požadavky a sledovatelnost zadání

Zdroj: uživatelem dodané `zadani_sportovni_klub_v2.odt` („Zadání semestrální práce: Informační systém pro správu sportovního klubu“) a doplňující pokyny pro tento ročníkový projekt. ODT byl při návrhu přečten z jeho `content.xml`, nikoli odhadnut z názvu. Doplnění uživatele zpřesňuje databázi, bezpečnost a etapové předání; nezužuje finální funkční rozsah ODT.

**Aktuální rozsah je E0 + P1–P8.** Flyway V1–V24 realizuje 40 tabulek včetně historie účasti a přečtení zpráv. Kompletní akceptace a předání patří do P9. Provedené kontroly uvádí [ověření](verification.md).

## P4 — soutěžní konfigurace

P4 implementuje formáty, soutěže, ročníky a přihlášky sezónních klubových i externích týmů, úplné bodování podle výsledku/ukončení a rozsahů skóre, obě soutěžní kontumace, kritéria pořadí a H2H politiku. Backend a skutečné UI navazují na R12/R13/R14/R16 a T01/T03/T04/T07/T08/T10/T11. Výsledky, uzamčení jejich konfigurace a výpočty pořadí a statistik tvoří P6. Konkrétní lokální akceptační scénáře a omezení uvádí [ověření](verification.md); P4 není uzavření celé E3 ani projektu.

## Rozhraní pro práci se záznamy

Správní tabulky používají MUI X Data Grid Community s vestavěnou editací, řazením, rychlým filtrem bez diakritiky a stránkováním. Řazení a hledání pracují s celým seznamem v oprávněném rozsahu účtu. Tabulky a editory pokrývají R01, R02 a R12–R16. Tabulka účastníků zpřístupňuje dostupnost, nominace a docházku podle R03–R06. Změna se týká frontendu a T01, T02 a T11. Čtení i zápis zachovávají existující oprávnění ADMIN, trenéra, hráče, rodiče a CHILD a nemění databázové schéma. Ovládání popisuje [uživatelská příručka](user-guide.md).

Pro R01 správce upravuje všech pět osobních údajů z tabulky hráčů i z evidence osob. Zápis používá stávající správní API osob. Propojení účtu, změny jeho oprávnění a založení členství používají vlastní formuláře v bočním panelu.

Potvrzení i chyby při ukládání se v rámci T02 zobrazují v plovoucích oznámeních. Potvrzení je vpravo dole, chyba nahoře uprostřed. Pole s neplatným vstupem zůstávají označená.

Předpisy a historie úhrad pro R07 používají MUI X Data Grid. Správce může v tabulce měnit název, splatnost a částku předpisu s kontrolou verze na serveru. Zprávy pro R11 mají prohledávatelný seznam konverzací, chronologický chat a panel účastníků. Server určuje rozsah čtení a zápisu podle účasti a týmového kontextu.

Profil hráče používá tabulky MUI X pro historii členství a výsledky statistik (R01, R15, R16). Přehled tréninků používá MUI X Charts a existující data o dostupnosti a docházce (R03, R04, R06). Součty jsou dostupné u zveřejněných a dokončených tréninků v rozsahu správy potvrzeném serverem.

Přehled zobrazuje posledních pět oznámení z vlastní schránky (R08, R10). Oznámení lze hromadně označit jako přečtená. Zprávy si evidují přečtení zvlášť pro každého účastníka (R11). Navigace zobrazuje oba počty samostatně a nabízí odhlášení. Nápověda vybírá kapitoly podle uživatele a jeho vazeb (R02, T14). Provozovatel může měnit texty za běhu. Odpověď 401 z chráněného zdroje, odhlášení i změna účtu v další záložce obnovují hranici přihlášeného obsahu (T09, T10).

Otevřený kalendář, seznam a přehled oznámení a vlastní i rodičovské příspěvky se průběžně obnovují při práci v aplikaci (R03, R07, R10). Přehled obnovuje seznam tréninků i počet hráčů u vybraného tréninku (R03, R04). Detail akce po zápisu aktualizuje účastníka i souhrn docházky. Při společném tréninku více týmů se trenérovi průběžně obnovuje docházka svěřených hráčů. Při souběžné změně zobrazuje uložený stav vedle rozepsaných údajů (R06). Data dál poskytuje stávající REST API v rozsahu oprávnění přihlášeného účtu.

## Funkční požadavky ODT

| ID | Požadavek ze zadání | Návrh / důkaz pro finální akceptaci | Cílová etapa | Stav E0 + P1–P8 |
| --- | --- | --- | --- | --- |
| R01 | Správa hráčů, trenérů, týmů a základních údajů | Profily oddělené od účtů, sport, týmy, sezónní intervalová členství; CRUD UI/API a negativní týmové testy | E1 | P1–P3 implementují osoby, offline hráče, sezóny, týmy, trenéry, členství a ověřené účty |
| R02 | Administrátor, trenér, hráč a rodič/zákonný zástupce s odpovídajícími oprávněními | Systémové USER/ADMIN + odvozené trenér/hráč/rodič kontexty; typ STANDARD/CHILD; dítě pod ověřeným rodičem bez přístupu k financím; solo trenér se správou vlastního týmu; [negativní scénáře](authorization.md) | E1–E6 | P1–P4 aktuální účet, sessions a role, týmové/rodičovské hranice a ADMIN konfigurace soutěží; další doménová práva v P5–P9 |
| R03 | Tréninky, zápasy a další klubové akce | Obecný Event TRAINING/MATCH/OTHER; kalendář, místo/čas, změna/zrušení, stejně pro oba sporty | E2 | P5 kalendář se třemi typy, publikace, úprava, zrušení a dokončení. |
| R04 | Potvrzování účasti a omluvy hráčem/rodičem | Samostatná Availability s autorem; vlastní hráč nebo schválené dítě; uzávěrka a validace | E2 | P5 vlastní dostupnost a dostupnost dítěte s poznámkou do uzávěrky tréninku, zápasu nebo klubové akce. Skutečná docházka je oddělená od odpovědí. |
| R05 | Trenér z dostupnosti připraví nominaci | Samostatná Nomination; publikace, náhradníci, audit, notifikace; dostupnost nenominuje automaticky | E2 | P5 návrh, zveřejněná nominace a změna s oznámením. |
| R06 | Evidence skutečné docházky | Samostatná Attendance pro obecnou událost; skutečnost až po začátku, oddělená od dostupnosti/nominace | E2 | P5 samostatná docházka a u zápasu nastoupení. |
| R07 | Členské příspěvky, splatnosti a stav úhrady; skutečné platby zadává admin | Předpis na osobu, částečné úhrady, evidovaná storna; odvozené nesplaceno/částečně/zaplaceno; příklad 1000→400→600→storno v [roadmapě](roadmap.md) | E4 | P7 správa předpisů a úhrad, vlastní a rodičovské čtení, stavy a součty podle měny |
| R08 | Upozornění na blížící se a prodlené splatnosti členovi i administrátorovi | Scheduler a schránka: standardní člen/oprávněný rodič a adminové, nikdy CHILD; deduplikace a zastavení po úhradě | E4 | P7 výzvy před splatností a po splatnosti a správní upozornění na nedoručitelnou výzvu |
| R09 | Platební brána mimo rozsah | Zaznamenání platby provedené mimo aplikaci; žádná brána ani online strhávání | E4 | P7 správce zapisuje skutečně přijaté platby a eviduje storna |
| R10 | Notifikace nových událostí, změn a nominací | Transakční oznámení a doručení, vlastní schránka, přečtení a deduplikace; rollback a opakování bez ztráty/duplicit | E2 | P5 vlastní sportovní schránka, přečtení, transakční doručení a deduplikace. |
| R11 | Vnitrosystémová komunikace trenérů, hráčů a rodičů | Vlastní Conversation/Participant/Message a UI vedle notifikací; scoped čtení/odeslání; A11 | E5 | P8 dodává přímé a skupinové konverzace v sezónním týmu, správu účastníků a historii od jejich připojení. |
| R12 | Správa soutěží a sezón | Sportovní Competition, CompetitionSeason, účastníci a archivace sezóny | E1+E3 | P2 sezóny a archivace; P4 soutěže, ročníky, přihlášky a jejich správní UI |
| R13 | Zápasy, soupeři, výsledky a individuální statistiky po zápasu | Match, externí Team, neměnné revize skóre/částí/účastníků, admin typed definice a hodnoty skutečných účastníků | E3 | P2 externí soupeři, P4 formáty a pravidla, P5 termín a strany zápasu. P6 potvrzuje, opravuje a anuluje výsledky a ukládá individuální hodnoty podle konfigurace sportu. |
| R14 | Tabulky a pořadí ze zaznamenaných výsledků | Jen aktivní potvrzené výsledky; admin bodování/tie breakers, minitabulka, přepočet a verze cache | E3 | P4 soutěžní konfigurace. P6 počítá tabulku z oficiálních výsledků včetně minitabulky a auditované shody. Přepočet probíhá při čtení. |
| R15 | Týmové a individuální statistiky | Týmové součty z výsledků, individuální definice/typed hodnoty, agregace SUM/AVG/COUNT atd. podle typu; filtry tým/hráč/sezóna | E3 | P6 zobrazuje týmové a individuální souhrny a umožňuje zvolit sezónu na profilu hráče. Na soupisce jsou u spoluhráčů dostupné počty startů a výsledky za společný sezónní tým po soutěžích. |
| R16 | Historie sezón, výsledků a statistik | Archivované sezóny, členství a revize; změna profilu/statistiky nepřepisuje význam minulých hodnot; upgrade/restore test | E1–E6 | P2 historie členství a sezón, P4 ochrana konfigurace, P6 neměnné revize výsledků, snímků i statistik. Provozní obnova zálohy patří do P9. |

## Technické a výstupní požadavky ODT

| ID | Požadavek ze zadání | Konkrétní řešení a akceptace | Cílová etapa | Stav E0 + P1–P6 |
| --- | --- | --- | --- | --- |
| T01 | Samostatný webový frontend přes REST API | Next.js App Router, TypeScript, Spring REST, credentials a CSRF | E0–E6 | P1–P6 používají skutečné REST API. Správní tabulky a řádkové editory používají existující kontrakty, session a CSRF. |
| T02 | Responzivní desktop a mobil | Navigace, přehledy, formuláře a kalendář na obou velikostech | E0–E6 | P1–P6 mají responzivní navigaci, kalendář a sdílené tabulky. Širší tabulky mají na mobilu vlastní vodorovný posuv. Provedené kontroly uvádí [ověření](verification.md) |
| T03 | Java/Spring Boot REST backend | Zachované vrstvy/DTO šablony, Java 17/Spring Boot 4, transakční service a omezené repository dotazy | E0–E6 | Implementovaný auth/info, členský/rodičovský a soutěžní konfigurační backend P1–P4 |
| T04 | Alespoň dva týmové sporty bez změny kódu | Sporty v DB v jedné instalaci současně; každý tým právě jeden sport; fotbal a basketbal s odlišným bodováním, kritérii shody a statistikami; dva plné scénáře E3 | E1+E3 | P1–P4 oba sporty, týmy a soutěžní konfigurace bez sportovních větví; úplné výsledkové scénáře až P6 |
| T05 | Admin spravuje názvy a typy individuálních statistik v UI | Stabilní definice a neměnné verze; INTEGER/DECIMAL/BOOLEAN/TEXT, kompatibilní validace/agregace; dynamický formulář | E3 | P6 dodává správu definic, jejich verzí a dynamický formulář zápisu výsledku. |
| T06 | Obecný model akcí nezávislý na sportu | Jeden Event se třemi typy, specializovaný Match jen pro výsledkové údaje | E2 | P5 společný Event a specializovaný Match pro strany a konfiguraci. |
| T07 | Relační DB pro členy/týmy/akce/soutěže/sezóny | PostgreSQL 16, UUID/FK/constraints, etapové Flyway migrace, validate; ERD a návrh SQL v [DB](database-design.md) | E0–E5 | V1–V8 realizují 25 z 38 tabulek, včetně kalendáře a sportovní schránky. |
| T08 | Uložení a analýza historie sezón | Nemazat minulá členství/výsledky/statistiky, archivované přehledy; verzování definic a pravidel | E1–E6 | P2 historie členství a sezón, P4 uzamčení použité konfigurace, P6 neměnná historie výsledků a verzí statistik. Provozní obnova zálohy patří do P9. |
| T09 | Registrace, login, bezpečné hashování hesla | Zachovaný BCrypt UserService, JSON session tok, CSRF, session fixation ochrana, logout, 401/403 | E0 | Implementováno E0 + P1–P3 včetně odvolání sessions; provedené kontroly viz [ověření](verification.md) |
| T10 | Víceúrovňový role přístup | Systémová role + typ účtu + tým/dítě + čas/stav; CHILD finance deny; serverová kontrola každého detailu/seznamu/zápisu; negativní scénáře autorizace | E0–E6 | P1–P6 aktuální účet, ADMIN, týmové a rodičovské čtení. P7 omezuje příspěvky a výzvy na správce a oprávněné STANDARD účty. |
| T11 | Unit a integrační testy backendu i frontendu | Backend unit a PostgreSQL/Spring integration; frontend unit a komponentové/provider HTTP integration; stage akceptace a CI | E0–E6 | Unit, HTTP, PostgreSQL a prohlížečové scénáře včetně editace přímo v tabulkách. [Mapa funkcí a testů](test-coverage.md), konkrétní běhy jsou v přehledu ověření. |
| T12 | Nasazení s Docker/Compose a HTTPS | Multi-stage images, DB healthcheck, TLS proxy/secure cookie, záloha a obnova podle [deployment](deployment.md) | E0+E6 | Konfigurace a návod připravené; skutečné produkční HTTPS nasazení zatím neproběhlo |
| T13 | Kompletní funkční webový IS | Všechny R01–R16 a T01–T12 mají implementaci a akceptační důkaz, včetně obou sportů | E6 | Otevřené do dokončení zbývajícího rozsahu a úplné akceptace. |
| T14 | Projektová dokumentace a uživatelská příručka | Aktuální skeleton postup a plánované workflow čtyř rolí, následně skutečné obrazovky a postupy [příručky](user-guide.md) | E0–E6 | Příručka skutečného P1–P4; čtyři úplné klubové postupy se dokončí s navazujícími funkcemi |

## Dodatečná omezení uživatele

| ID | Upřesnění | Řešení / hranice |
| --- | --- | --- |
| U01 | Template pouze zdroj, žádný commit/push/nastavení/viditelnost původního repozitáře | Práce výhradně v novém `sport-club-system`, vlastní Git historie; původ a licence zachované. Nový [veřejný repozitář](https://github.com/Dasky02/sport-club-system) byl publikován jako samostatný závěrečný krok po kontrole obsahu. |
| U02 | Zachovat vhodnou architekturu a implementace šablony | Vrstvy, package, UUID User/BCrypt, UserRepository/UserService, AuthController/records, error handler, info/OpenAPI, wrapper, PostgreSQL/Testcontainers; cílené opravy místo paralelní autentizace. |
| U03 | Převod Vite do Next.js; nový monorepo základ | `backend/`, `frontend/`, Docker/CI/cache paths a VERSION; nepoužívat Vite/Apache ani browser URL s Docker hostname. |
| U04 | Dynamické statistiky s validací a agregací | Verze definice, typed hodnoty, seznam povolených agregací, null/zero pravidla a historická kompatibilita v [modelu](domain-model.md). |
| U05 | Konfigurovatelné tabulky pro oba sporty | Admin datová pravidla, pořadí kritérií shody, minitabulka, chybějící vzájemné zápasy, přepočet potvrzených výsledků; ne ruční pořadí bodů. |
| U06 | Oddělení účtu, hráče a rodičovské vazby; týmová autorizace | Person/User/PlayerProfile, GuardianLink přes osobu a intervalová členství; USER nemá automaticky tým ani dítě. Dětský účet vyžaduje rodiče, evidovaný hráč bez účtu nikoli. |
| U07 | Částečné úhrady, splatnosti, admin zaznamenává platbu | Několik fee_payments na předpis a auditem podložené storno, transakční limity; jen skutečně provedené platby. Kredit a alokace více předpisů nejsou povinné zadáním ani součástí tohoto modelu. |
| U08 | Historie členství a výsledků/statistik nesmí zmizet | Vlastní sezónní data, datumované vztahy, append-only revize, archivace a řízené admin opravy. |
| U09 | Rozsáhlé funkce navazující, pravdivý stav | Žádné prázdné controllery/fiktivní API v E0. Tento přehled, roadmapa a příručka výslovně odlišují skutečný skeleton a plán. |
| U10 | První MVP pro jeden sport není finální rozsah | První vertikální scénář může být fotbal; E3 a E6 musí akceptovat basketbal konfiguračně bez úprav kódu ve stejné aplikaci. |
| U11 | Trenér může být jediný uživatel a spravovat svůj tým | Jeden STANDARD účet může mít správu instalace a trenérské přiřazení; hráči, rodiče ani další administrátor nepotřebují účty. Bezpečný jednorázový setup je implementovaný P1; týmy, hráči a vlastní trenérská přiřazení jsou implementovaná P2. |
| U12 | Dětský účet je potomek rodiče s omezenými právy | P3 CHILD má vlastní hráčský profil, schváleného aktivního STANDARD rodiče a samostatnou aktivaci. Poslední kvalifikovaný rodič zanikne → zákaz a odvolání sessions včetně starých cookies po reaktivaci. Regrant/povolení rodiče dítě automaticky neaktivuje. P7 vyřazuje finanční výzvy ze všech operací schránky CHILD a blokuje finanční API. |

## Hodnocení a důkazy

ODT hodnotí úplnost funkcí, kvalitu kódu a dobrou praxi, přívětivé UI, správné role, obecnost sportů a kvalitu dokumentace. Důkazem je fungující vertikální scénář, reviewed PR a relevantní test, ne počet tabulek či názvů rolí. Každý navazující PR uvádí ID požadavků, skutečně dodaný rozsah, migrační dopad a provedené testy. Hotová funkce aktualizuje tuto tabulku z „navrženo“ na „implementováno“ až po konkrétní akceptaci.

Závěrečná akceptace E6 musí projít všechny čtyři klubové kontexty, omezené dětské přihlášení pod rodičem i režim jediného trenéra a celé dvě sportovní konfigurace od správy členů po archivovanou sezónu, včetně finance+notifikací+samostatné komunikace. Všechny neprovedené kontroly, známé chyby a nedokončené funkce jsou viditelné ve výsledku předání; není dovoleno je schovat pod „další rozšíření“, když jsou součástí ODT.

Relativní doporučený harmonogram ODT (2 týdny návrh, 5 implementace, 2 testování/nasazení) je zachovaný v [roadmapě](roadmap.md). Konkrétní počáteční datum a kapacita týmu zatím nejsou sjednané.

### Doplnění P7–P9 pro provoz (T08, T10, U12)

Příspěvky podporují serverové filtrování při zachování rozsahu správce, člena a rodiče. Zprávy používají hranice historie podle členství a viditelnosti zprávy. Distribuce obsahuje obnovitelné vydání a kontrolu dvojice obrazů pro společný origin. Beze změny tabulek a oprávnění. Stav ověření uvádí [protokol](verification.md). O přijetí klubem rozhodne [pilot](demo.md#pilot).

R02, R08, R10, R11, T14 – soupiska zobrazuje období ve společném sezónním týmu, schránka umožňuje odvolat mazání, správce publikuje veřejné sdělení při přihlášení. Text zpráv je v databázi šifrován serverem. Kontaktní telefon používá mezinárodní zápis.


R02, R11 a T12 doplňuje V25, profilový export a [provozní postup](security-operations.md). Aktivace oddělených rolí a lokálního HTTPS vyžaduje příslušné Compose soubory. Úplná akceptace vyžaduje ověření konkrétního nasazení a doplnění zásad provozovatelem.
