# Provozní ochrana osobních údajů

## Režimy spuštění (T12)

HTTP sestava z README zůstává pro vývoj se smyšlenými údaji. Pro novou oddělenou instalaci připravte v neveřejném souboru prostředí tři nezávislá náhodná hesla POSTGRES_PASSWORD, APP_DB_PASSWORD a MIGRATION_DB_PASSWORD. Nepoužívejte příklady v ostrém provozu. Rezervovaná jména club_app a club_migration nesmí být jménem správce databáze.

```sh
docker compose -p klub-local -f docker-compose.yml -f deploy/compose.roles.yml -f deploy/compose.local-https.yml up -d --build --wait
```

Otevřete https://localhost:8443. Port změníte pomocí CLUB_TLS_PORT. Proxy naslouchá jen na IPv4 loopbacku. Na Windows spusťte z kořene projektu následující příkaz.

```powershell
./scripts/local-ca.ps1 -Project klub-local
```

Skript uloží pouze veřejný certifikát do .verification a zobrazí jeho otisk. Ověřte původ certifikátu a projekt. Pouze pokud chcete autoritě důvěřovat pro všechny weby aktuálního účtu Windows, spusťte skript znovu s přepínačem `-Trust` a potvrďte otisk. Po ukončení vývoje odstraňte příslušnou autoritu podle otisku v certmgr.msc. Nesdílejte privátní klíč autority. Ztráta lokálního svazku Caddy vyžaduje novou kontrolu důvěry. Pro veřejnou doménu použijte místo posledního souboru docker-compose.prod.yml a postup v [nasazení](deployment.md). Neinstalujte lokální autoritu klientům veřejného webu.

### Ověření HTTPS na Windows bez instalace autority

V čistém klonu s Docker Desktopem uložte výše uvedená tři hesla do lokálního `.env` v kořeni. Pro test vypršení relace přidejte před spuštěním `CLUB_SESSION_TIMEOUT=1m`. Použijte nový název projektu a prázdné svazky. Po spuštění a exportu certifikátu podle předchozího postupu ověřte v PowerShellu pomocí Pythonu 3 název serveru, řetězec certifikátů i směrování API.

```powershell
python -c "import ssl,json,urllib.request as u; ctx=ssl.create_default_context(cafile='.verification/klub-local-root.crt'); r=u.urlopen('https://localhost:8443/api/actuator/health',context=ctx,timeout=10); assert json.load(r)['status']=='UP'; print('HTTPS OK')"
docker compose -p klub-local -f docker-compose.yml -f deploy/compose.roles.yml -f deploy/compose.local-https.yml ps
```

Jediné mapování na hostitele má být `127.0.0.1:8443->443/tcp`. Samotné interní porty bez šipky nejsou publikované. Při změně projektu nebo portu upravte i příkazy. V prohlížeči bez důvěry v místní autoritu očekávejte varování.

Pro test v Chromiu použijte samostatný PowerShell, Node z `.nvmrc` a pouze tuto izolovanou instalaci. Test registruje fiktivní účty. Výjimka z ověření certifikátu v Playwrightu platí jen pro testovací kontext. Předem proveďte samostatnou kontrolu certifikátu výše.

```powershell
Push-Location frontend
npm ci
npx --no-install playwright install chromium
$env:E2E_BASE_URL = 'https://localhost:8443'
$env:E2E_API_URL = "$env:E2E_BASE_URL/api"
$env:E2E_SECURITY_HTTPS = 'true'
$env:E2E_IGNORE_HTTPS_ERRORS = 'true'
npx --no-install playwright test e2e/frontend-release.spec.ts --project desktop --workers 1 --trace off
Pop-Location
docker compose -p klub-local -f docker-compose.yml -f deploy/compose.roles.yml -f deploy/compose.local-https.yml down
```

Příkaz zachová data i autoritu. Pro běžnou práci vraťte časový limit relace na původní hodnotu. Při publikaci obrazů spouští workflow pro relativní `/api` tentýž scénář přes `scripts/smoke_images.sh`. Veřejnou doménu a automatickou obnovu certifikátu ověřte zvlášť podle [postupu nasazení](deployment.md).

## Databázové role a aktualizace

Doplněk deploy/compose.roles.yml je určen pro vlastní čistý PostgreSQL cluster. Správce inicializuje rozšíření a přihlašovací role. Samostatný kontejner migrate spouští Flyway jako club_migration. Po migraci grants přidělí explicitní seznam tabulek a operací. Aplikace běží jako club_app bez Flyway a se svazkem klíčů jen pro čtení. Po přidání tabulky zkontrolujte grants.sql. Databázové role nenahrazují kontrolu oprávnění jednotlivých uživatelů v backendu.

**Existující instalace:** Nepřipojujte tento doplněk přímo ke starému svazku. Vlastníkem původních objektů je jiná role. V odstávce pořiďte ověřenou zálohu a přeneste na čistý server všechny původní klíče. Nejprve spusťte db a roles. Obnovte dump do prázdné databáze pod vlastníkem club_migration s vypnutou obnovou vlastníků a ACL. Před spuštěním migrace ověřte vlastnictví tabulek a funkcí včetně historie Flyway. Vyzkoušejte upgrade na izolované kopii a původní instalaci uchovejte vypnutou pro návrat. Neobnovujte jen část schématu. Nepoužívejte tento postup na sdíleném clusteru.

## Klíče a rotace (R11)

Při první migraci se uloží čtyři nezávislé klíče do adresáře .sport-club v domovském adresáři backendu. V Dockeru používají svazek message-keys. Kdo má databázi i klíče, může data přečíst. Omezte přístup k hostiteli, Dockeru i zálohám, použijte šifrování disku. Frontend nesmí získat žádný klíč. Vnitřní Docker síť nepřekračuje hostitele. Pro vzdálenou DB nastavte ověřované TLS zvlášť.

1. Zastavte zápisy a zazálohujte databázi i klíče. Zvolte dosud nepoužité vyšší číslo verze, například 2.
2. V sestavě s oddělenými rolemi připravte klíče pod stejným projektem. Příklad pro lokální variantu používá jednorázový kontejner.

   ```sh
   docker compose -p klub-local -f docker-compose.yml -f deploy/compose.roles.yml -f deploy/compose.local-https.yml run --rm --no-deps --entrypoint sh migrate /prepare-keys.sh 2
   ```
3. Zálohujte rozšířený svazek. Nastavte CLUB_KEY_VERSION na 2 a znovu vytvořte backend. Ověřte čtení původních dat i nový zápis. Při chybě zastavte provoz a obnovte správnou sadu klíčů.
4. Nové zápisy používají novou verzi. Staré záznamy vyžadují původní klíče. Rotace nepřepisuje historické zprávy. Při úniku klíče izolujte instalaci a posuďte i nutnost přešifrování historie a ohlášení incidentu.

## Šifrovaná záloha a obnova

Nástroj vyžaduje Python 3, Docker a GnuPG v PATH nebo cestu v CLUB_GPG. Používejte dvě ověřené veřejné šifrovací identity s odlišnými úplnými otisky. Soukromé dešifrovací klíče uchovávejte mimo server. Zálohujte v době bez migrací, rotace a změn svazků.

```sh
python scripts/secure_backup.py klub-local backup "$DB_DIR" "$KEY_DIR" "$DB_FPR" "$KEY_FPR"
python scripts/secure_backup.py klub-obnova restore "$DUMP_FILE" restore_overeni
```

První příkaz vytváří dvě šifrované kopie se stejnou časovou značkou v UTC v oddělených adresářích. Použijte samostatná chráněná úložiště mimo pracovní strom. Druhý příkaz používejte jen na izolovaném projektu a s důvěryhodným archivem. Vytvoří novou databázi bez původních rolí a ACL. Nepřepisuje tabulky provozní databáze. Pro obnovení klíčů rozbalte ověřený archiv do prázdného neveřejného adresáře na šifrovaném disku (`umask 077`, `gpg --decrypt "$KEY_FILE" | tar -xf - -C "$EMPTY_DIR"`). Zkontrolujte názvy, vlastníka a práva 0600. Před startem backendu zpřístupněte obnovené klíče jen uživateli aplikace. Ověřte příslušnou verzi, oprávnění DB, přihlášení a čitelnost kontaktu i starší zprávy. Při chybě obnovy izolovaný cíl nepoužívejte.

Plánovači na hostiteli předejte příkaz backup s absolutními cestami a upozorněním na nenulový návratový kód. Příklad pro cron po nastavení proměnných v soukromé konfiguraci plánovače:

```cron
0 */12 * * * /usr/bin/python3 /srv/klub/scripts/secure_backup.py klub-local backup "$DB_DIR" "$KEY_DIR" "$DB_FPR" "$KEY_FPR"
```

Na úložišti nastavte životní cyklus podle schválené doby obnovy. Kopie klíčů musejí pokrývat všechny dosud potřebné zálohy i živá data. Kontrolujte stáří posledního dokončeného páru a pravidelně ověřujte obnovu. Nikdy automaticky nemažte poslední použitelnou kopii. Starší zálohy a WAL mohou obsahovat čitelné údaje.

## Opakovatelná zkouška obnovy

Z kořene repozitáře spusťte `python scripts/check_recovery.py`. Potřebujete Docker s Compose podporujícím `!override`, Python 3.10+, balíček requests a GnuPG včetně gpg-agent a gpgconf. Ve Windows skript umí použít také GnuPG z Git for Windows. Nevyžaduje provozní hesla ani privátní klíče.

Test vytvoří dva náhodně pojmenované projekty s PostgreSQL a backendem. API zpřístupní jen na náhodném portu lokálního počítače. Pracuje se smyšlenými daty a jednorázovými identitami GnuPG. Po záloze odstraní zdrojové svazky. Do druhého projektu obnoví klíče i dump včetně vlastníků objektů, porovná záznamy a ověří oprávnění a nové zápisy přes API. Neplatné klíče zkouší nad dočasnými kopiemi. Na konci uklidí testovací projekty. Test nepoužívejte k obnově skutečných dat. Neověřuje přenos mezi fyzickými servery ani dostupnost provozních klíčů.

## Vyřízení žádosti člena

Před provozem vyplňte informace o skutečném správci, příjemcích, účelech, právních titulech a schválených lhůtách v PRIVACY_POLICY.md. Zpřístupněte je i členům bez účtu. Ověřte totožnost a oprávnění zástupce mimo veřejné kanály. Zaznamenejte datum, rozsah, rozhodnutí a předání bez kopií dokladů v důvodech změn. Profilový JSON obsahuje jen údaje z /me/person. Při žádosti o úplnou kopii posuďte také členství, docházku, platby, komunikaci a audit. Chraňte přitom práva ostatních osob. Odpověď doručte ověřenému příjemci bezpečnou cestou.

| Kategorie | Kdy prověřit nezbytnost uchování |
| --- | --- |
| Kontakty, účet a rodinné vazby | Při ukončení členství, odvolání vazby nebo žádosti |
| Sportovní historie a výsledky | Při archivaci sezóny a po skončení účelu evidence |
| Konverzace a potvrzení přečtení | Po uzavření sezóny a po skončení účelu komunikace |
| Příspěvky a platby | Po uplynutí příslušných účetních a právních lhůt |
| Bezpečnostní audit | Po skončení potřeby vyšetření událostí a ochrany nároků |
| Zálohy a WAL | Při vyřazení kopie a po každé obnově |

Pro každou kategorii určete odpovědnou osobu, lhůtu a rozsah případné výjimky. Odchod z týmu sám o sobě neznamená smazání. Nepoužívejte hromadný výmaz bez ověření povinností.

Pro schválenou minimalizaci nepropojené osoby je k dispozici deploy/minimize-person.sql. Spouští se přes psql s proměnnou person_id. Výchozí režim provede rollback. Pouze po kontrole identity, návazností, zálohy a schválení případu použijte navíc `-v apply=true`. Výsledek INSERT 0 1 značí jeden dotčený záznam. Skript vynechá osoby s účtem, hráčským profilem, rodičovskou vazbou nebo předpisem. Odstraní kontakty a datum narození a nahradí jméno. UUID a audit zůstávají. Jde o omezenou pseudonymizaci, nikoli nevratnou anonymizaci celé historie. Navázané případy vyžadují individuální posouzení. Po obnově starší kopie před otevřením provozu zopakujte schválené výmazy.
