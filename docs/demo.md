# Ukázkový klub a pilot

## Vytvoření kopie

Použijte Docker, JDK 17 a Python 3.10+ s časovým pásmem Europe/Prague. Z kořene v PowerShellu spusťte

```powershell
Push-Location backend
.\mvnw.cmd -B -ntp "-Dtest=DemoExport" "-Ddemo.python=python" test
Pop-Location
```

Vyberte nově vytvořený adresář `.verification/demo-<UUID>` podle výpisu. V příkazech nahraďte cestu daným adresářem.

```powershell
$demo = ".verification/demo-<UUID>"
python scripts/demo_server.py $demo start
```

Otevřete http://localhost:13089. API poslouchá na localhost:18089. V souboru `accounts.json` jsou náhodná hesla jen k této kopii. Uchovejte adresář mimo Git, včetně zálohy a souboru účtů. Každou roli otevřete v samostatném profilu prohlížeče, karty jednoho profilu sdílejí přihlášení.

| Klíč účtu | Co předvést |
|---|---|
| spravce | Dva sporty, tři sezóny, pravidla a přihlášky, součet příspěvků, částečná úhrada a storno |
| trener-1 | Docházka, nominace a výsledek fotbalu U15 |
| trener-3 | Basketbal U15 se čtvrtinami |
| rodic-1 | Přepnutí mezi dvěma dětmi a odpověď za jedno z nich |
| hrac-1 | Dětský profil a sport bez přístupu k financím |
| hrac-31 | Dospělý hráč, vlastní přehled a zprávy |
| novy-1 | Doplnění profilu nového uživatele |

Účty hrac-16 a hrac-60 slouží pro zamítnutí přístupu. Čas ukázky vychází z data generování. Pro nové termíny a splatnosti vygenerujte jiný export.

DemoExport vytváří klub přes REST v Testcontainers, obnovuje dump do další DB a porovnává otisky tabulek. `counts.txt` patří k okamžiku exportu. Při spuštění serveru už mohou vzniknout další výzvy. Příkaz `python scripts/demo_server.py $demo stop` odstraní jen kontejnery a svazek této kopie včetně úprav od spuštění. Export zůstává pro další start.

## Zátěžová sada

Po zastavení kopie spusťte

```powershell
python scripts/demo_server.py $demo start --load-profile
python scripts/demo_benchmark.py $demo
python scripts/demo_server.py $demo stop
```

Profil doplní přímo do zahoditelné DB hráče, předpisy, akce a zprávy. Benchmark čte stránky vyhledávání z jedné relace správce ve 20 vláknech. Měřte bez souběžného sestavování. Nepoužívejte k testu běžná klubová data.

## Pilot

Dva týdny v jednom klubu. Připravte pro každou roli vlastní zařízení nebo profil. První pokus bez navádění, druhý s příručkou. Zvlášť projděte klávesnici, NVDA a čtečku telefonu. Zaznamenejte bez osobních údajů každý pokus.

| Role a úkol | Cíl | Čas | Dokončeno | Pomoc a místo zaváhání | Oprava a opakování |
|---|---:|---|---|---|---|
| Rodič omluví jedno ze dvou dětí | 30 s | | | | |
| Hráč najde nominaci | 15 s | | | | |
| Trenér zapíše 18 účastí | 2 min | | | | |
| Správce zaeviduje část úhrady | 45 s | | | | |
| Správce založí tým, přidá pět hráčů a zveřejní trénink | 15 min | | | | |

Při záměně osoby, nesprávném zůstatku, ztrátě dat nebo porušení soukromí pozastavte nasazení a ověřte opravu s dotčenou rolí. Na závěr zapište týdenní úsporu času, zbývající dvojí evidenci, odpovědnost za podporu, cenu, rozhodnutí vedení a případnou překážku nákupu.
