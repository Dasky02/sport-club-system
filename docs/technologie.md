# Použité technologie a důvody jejich volby

Sport Club System má webové rozhraní v Next.js, REST API ve Spring Bootu a databázi PostgreSQL. Frontend zobrazuje data a odesílá požadavky. Backend ověřuje oprávnění a vynucuje klubová pravidla. Databáze uchovává vztahy, historii a omezení integrity. Toto rozdělení odpovídá požadavkům na samostatný webový frontend, Java backend a relační databázi (T01, T03 a T07). [Požadavky projektu](requirements.md)

## Next.js, React a TypeScript

### Proč Next.js místo samotného Reactu

React používáme dál pro komponenty. Next.js je framework nad Reactem, který jsme zvolili kvůli jednotné struktuře víceobrazovkové aplikace. React s Vite by pro klubový systém také stačil. Tým by si k němu vybral router, například React Router, a sjednotil způsob, jak se definují adresy stránek, parametry a sdílené rozložení. Next.js má tyto konvence přímo v App Routeru, takže nové obrazovky přidáváme podle stejného vzoru. [Dokumentace Reactu](https://react.dev/learn/build-a-react-app-from-scratch#routing) · [Dokumentace App Routeru](https://nextjs.org/docs/app/getting-started/layouts-and-pages)

V našem projektu je adresa vidět přímo ze struktury složek. Soubor `app/calendar/page.tsx` odpovídá `/calendar` a `app/events/[eventId]/page.tsx` pokrývá detail podle ID události. Next.js trasu zaregistruje podle umístění souboru. Společný `app/layout.tsx` obaluje stránky stejnou hlavičkou a přihlašovacím kontextem. To udržuje konzistentní navigaci, když postupně přidáváme kalendář, soupisky a správu klubu. Data a oprávnění dál řeší Spring REST API. [Stránky aplikace](../frontend/src/app) · [Společný layout](../frontend/src/app/layout.tsx) · [API kontrakt](api-contract.md)

Tato volba ovlivňuje i nasazení. React s Vite lze nasadit jako statické soubory. Naše konfigurace Next.js využívá výstup `standalone`, který v Dockeru běží jako samostatná služba na Node.js. Za jednotnou strukturu frontendu tak v této konfiguraci platíme provozem samostatného Node.js procesu. [Konfigurace Next.js](../frontend/next.config.ts) · [Dockerfile](../frontend/Dockerfile)

### TypeScript a komunikace s API

TypeScript při vývoji a sestavení kontroluje typy vstupů komponent a strukturu dat očekávaných z API. Například seznam akcí a detail události mohou používat stejné typy pro stav akce. Skutečné požadavky validuje Spring. Společný klient postavený na Axiosu řeší adresu API, odesílání session cookie, CSRF token pro zápisy a zpracování chyb. [Závislosti frontendu](../frontend/package.json) · [Klient API](../frontend/src/api/api.ts)

## Java 17, Spring Boot a Spring Security

Java a Spring Boot vycházejí ze zadání a navazují na používanou šablonu. Zachovali jsme základ pro účty a REST API. Spring MVC přijímá JSON požadavky a validuje vstupní DTO. Služby rozhodují o oprávněních, kontrolují klubová pravidla a řídí transakce. Repozitáře se starají o přístup k datům. Při zveřejnění zápasu tak lze v jedné transakci změnit stav události, vytvořit seznam účastníků a zapsat audit i sportovní oznámení. [Backendový POM](../backend/pom.xml) · [Služba událostí](../backend/src/main/java/cz/jpmad/springprojecttemplate/service/event/EventService.java)

Spring Security využívá existující přihlašovací základ s BCryptem a serverovou session. Prohlížeč posílá identifikátor session v cookie `JSESSIONID`. CSRF token chrání měnící požadavky před podvržením a při změně role nebo deaktivaci účtu dokáže backend zneplatnit dřívější session. Oprávnění vycházejí z aktuálního účtu a konkrétních vztahů v klubu. Rodič tak získá přístup přes schválenou vazbu na své dítě. [Pravidla autorizace](authorization.md)

## PostgreSQL, JPA a SQL

PostgreSQL 16 odpovídá relačnímu modelu klubu. Hráči, týmy, sezóny a jejich členství mají explicitní vazby, které databáze chrání cizími klíči. Historie členství potřebuje evidovat období platnosti a hlídat jejich překryvy. PostgreSQL k tomu nabízí rozsahy a omezení `EXCLUDE`, které zabrání překrývajícím se členstvím stejného hráče ve stejném sezónním týmu i při souběžném zápisu. Sporty, formáty a bodování ukládáme jako konfigurovatelná data, aby jeden klub mohl spravovat fotbal i basketbal ve stejné instalaci. [Databázový model](database.md) · [Migrace členství](../backend/src/main/resources/db/migration/V3__teams_seasons_and_memberships.sql)

Spring Data JPA s Hibernate používáme pro práci s mapovanými entitami, například uživatelským účtem. U složitějších dotazů používáme `NamedParameterJdbcTemplate` a explicitní SQL. U soupisek je tak v dotazu vidět, podle kterých týmových a rodičovských vazeb uživatel data smí číst. Stejná pravidla omezují záznamy i jejich celkový počet. JPA a JDBC používají stejnou databázi a mohou pracovat ve stejné Spring transakci. [Repozitář týmů](../backend/src/main/java/cz/jpmad/springprojecttemplate/repository/TeamDomainRepository.java)

## Flyway a databázové migrace

Flyway jsme zapnuli, aby se schéma i existující data vyvíjely podle verzovaných SQL skriptů v Gitu. Při startu backendu Flyway provede chybějící migrace v pořadí. Do tabulky `flyway_schema_history` ukládá provedené verze a kontrolní součty. Aplikovaný skript zůstává beze změny a další úprava dostane vlastní migraci. Prázdná databáze projde celou řadou V1–V8. Databáze po V7 použije při aktualizaci jen V8, která přidává kalendář a sportovní schránku. [Migrační skripty](../backend/src/main/resources/db/migration) · [Dokumentace Flyway](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/versioned-migrations)

Migrace V2 ukazuje, proč potřebujeme explicitní SQL. Rozšířila model účtů a zachovala stávající UUID i hashe hesel. Zároveň umožnila doplnit vazbu na osobu později. Skript tedy určuje i způsob převodu existujících dat. Hibernate s nastavením `ddl-auto: validate` při startu kontroluje, zda schéma odpovídá jeho mapovaným entitám. SQL migrace navíc definují databázová omezení a triggery, jejichž chování pokrývají testy na PostgreSQL. [Konfigurace backendu](../backend/src/main/resources/application.yml) · [Migrace identity](../backend/src/main/resources/db/migration/V2__identity_club_setup_and_sports.sql) · [Migrační test identity](../backend/src/test/java/cz/jpmad/springprojecttemplate/IdentityMigrationTests.java)

## Sestavení, provoz a testování

| Technologie | Důvod použití |
| --- | --- |
| Maven Wrapper, Node.js a npm | Wrapper určuje verzi Mavenu pro sestavení backendu. `.nvmrc` určuje verzi Node.js a `package-lock.json` umožňuje instalovat stejné frontendové závislosti přes `npm ci`. |
| Docker Compose a Caddy | Compose spouští databázi, backend a frontend s kontrolami dostupnosti služeb. Produkční konfigurace přidává Caddy pro HTTPS a směruje `/api` na backend pod stejnou doménou jako UI. |
| Springdoc OpenAPI a Actuator | OpenAPI popisuje rozhraní pro vývoj a ruční ověření požadavků. Actuator poskytuje health endpoint, který Compose používá ke kontrole dostupnosti backendu. |
| JUnit, Spring Test a Testcontainers | Backendové testy mohou spustit skutečný PostgreSQL v dočasném kontejneru. To umožňuje ověřovat právě ty migrace, triggery a omezení, na kterých projekt závisí. |
| Vitest, Testing Library a Playwright | Vitest s Testing Library pokrývá frontendovou logiku a komponenty. Playwright prochází uživatelské scénáře v prohlížeči nad běžící aplikací. |
| GitHub Actions | CI spouští backendové `verify`, lint, kontrolu typů, frontendové testy Vitest a sestavení. Kontroluje také veřejný obsah a konfiguraci Compose. |

[Lokální sestavení](../README.md) · [Nasazení](deployment.md) · [CI konfigurace](../.github/workflows/ci.yml) · [Mapa testů](test-coverage.md) · [Provedené ověření](verification.md)
