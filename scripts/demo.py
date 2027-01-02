"""Generate synthetic data only inside DemoExport's temporary Spring installation."""
import json
import os
import secrets
import sys
import uuid
from datetime import datetime, time, timedelta, timezone
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPCookieProcessor, Request
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

URL = f"http://127.0.0.1:{int(sys.argv[1])}/api"
OUT = Path(sys.argv[2])
try:
    ZONE = ZoneInfo("Europe/Prague")
except ZoneInfoNotFoundError:
    ZONE = datetime.now().astimezone().tzinfo
DAY = datetime.now(ZONE).date()
REASON = "Aktualizace klubové evidence"
credentials = {}


def at(day, hour=10):
    return datetime.combine(day, time(hour), ZONE).astimezone(timezone.utc)


def advance(day):
    tmp = OUT / "new-time"
    tmp.write_text(at(day).isoformat().replace("+00:00", "Z"), encoding="ascii")
    tmp.replace(OUT / "instant")


class Client:
    def __init__(self):
        self.open = build_opener(HTTPCookieProcessor(CookieJar())).open
        self.csrf = None

    def __call__(self, path, body=None, method=None):
        headers = {}
        if body is not None:
            if not self.csrf:
                self.csrf = self("/auth/csrf")
            headers = {"Content-Type": "application/json", self.csrf["headerName"]: self.csrf["token"]}
        request = Request(URL + path, data=json.dumps(body).encode() if body is not None else None,
                          headers=headers, method=method)
        try:
            with self.open(request, timeout=30) as response:
                raw = response.read()
        except HTTPError as error:
            message = json.loads(error.read()).get("message", "") if not path.startswith("/auth") else ""
            raise RuntimeError(f"{path}: HTTP {error.code} {message}") from None
        if path in ("/auth/login", "/me/person", "/club/setup"):
            self.csrf = None
        return json.loads(raw) if raw else None


def account(name):
    credentials[name] = {"username": "podlesi-" + name, "password": secrets.token_hex(18)}
    return credentials[name]


def signed_in(name):
    client = Client()
    client("/auth/login", credentials[name])
    return client


def contacts():
    key = uuid.uuid4().hex[:10]
    return {"email": f"clen-{key}@example.invalid", "phone": f"+420 000 {int(key, 16) % 1000000:06d}"}


def person(first, last):
    return api("/persons", {**contacts(), "firstName": first, "lastName": last})["id"]


def user(name, person_id, kind="STANDARD"):
    return api("/admin/users", {**account(name), "personId": person_id, "accountType": kind})["id"]


def create_people():
    coaches = [user(f"trener-{i+1}", person(name, ["Konečný", "Veselá", "Koutný", "Pospíšilová", "Špaček", "Burešová"][i]))
               for i, name in enumerate(["Jan", "Tereza", "Michal", "Eva", "Marek", "Jana"])]
    api(f"/admin/users/{coaches[1]}/role", {"role": "ADMIN", "reason": REASON}, "PATCH")
    guardians = [person(*pair.split()) for pair in (
        "Petr Malý", "Hana Benešová", "Jiří Zeman", "Alena Králová", "Robert Novotný",
        "Simona Marková", "Vojtěch Pokorný", "Jitka Jelínková", "Jan Kovář", "Eva Dvořáková",
        "Ondřej Liška", "Dana Horáková", "Michal Vlk", "Anna Veselá", "David Tichý",
        "Petra Tomanová", "Martin Bílý", "Klára Urbanová", "Ivo Černý", "Marta Strnadová")]
    parents = [user(f"rodic-{i+1}", key) for i, key in enumerate(guardians)]
    players = []
    first_names = """Ema Adam Pavel Klára Monika Patrik Ivana Tomáš Milan Petra
                   Anna Jakub Matěj Lucie Karolína Filip Veronika David Šimon Tereza
                   Sofie Lukáš Daniel Adéla Hana Martin Kateřina Ondřej Vojtěch Eliška
                   Natálie Michal Dominik Lenka Kristýna Radek Barbora Jiří Marek Simona
                   Marie Jan Richard Alena Zuzana Robert Diana Aleš Petr Denisa
                   Jana Václav Josef Markéta Andrea Radim Eva Matyáš Karel Jitka""".split()
    surnames = """Malá Beneš Zeman Králová Novotná Marek Pokorná Jelínek Kovář Dvořáková
                Lišková Horák Vlk Veselá Tichá Toman Bílá Urban Černý Strnadová
                Hlaváčová Kolář Beran Machová Sedláčková Kučera Dostálová Bláha Vaněk Holá
                Vlčková Kříž Šimek Žáková Šťastná Soukup Říhová Kadlec Procházka Kopecká
                Růžičková Hájek Švec Vacková Poláková Hrubý Beránková Vávra Krejčí Havlová
                Němcová Hruška Sýkora Slavíková Nováková Štěpánek Bartošová Rada Havel Čechová""".split()
    for i in range(60):
        child = i < 30
        player = api("/players", {"person": {
            **contacts(), "firstName": first_names[i], "lastName": surnames[i],
            "birthDate": f"{DAY.year - (14 if child else 25)}-04-12"}})
        if i < 22:
            indexes = [i if i < 20 else i - 20] + ([i - 2] if i in (4, 5) else [])
            for index in indexes:
                api(f"/players/{player['id']}/guardians/{guardians[index]}", {"reason": REASON}, "PUT")
        if i < 16 or not child:
            key = user(f"hrac-{i+1}", player["personId"], "CHILD" if child else "STANDARD")
            if child and i != 15:
                api(f"/admin/users/{key}/activate", {"reason": REASON})
            if i == 59:
                api(f"/admin/users/{key}/enabled", {"enabled": False, "reason": REASON}, "PATCH")
            player["user"] = key
        players.append(player)
    for i in range(2):
        Client()("/auth/register", account(f"novy-{i+1}"))
    return coaches, parents, players


def sport(index):
    basket = index == 1
    name = "Basketbal" if basket else "Fotbal"
    key = api("/sports", {"code": "BASKET" if basket else "FOOTBALL", "name": name})["id"]
    config = dict(scoreMode="SUM_SCORE", allowDraw=not basket, periodsRequired=True,
                  periodLabel="Čtvrtina" if basket else "Poločas", regulationPeriodCount=4 if basket else 2,
                  allowOvertime=basket, allowShootout=False, shootoutWinnerBonus=0,
                  friendlyForfeitLoserScore=0, friendlyForfeitWinnerScore=20 if basket else 3)
    fmt = api("/match-formats", {"sportId": key, "name": "Čtyři čtvrtiny" if basket else "Dva poločasy", "configuration": config})
    if not basket:
        api("/match-formats", {"sportId": key, "name": "Krátký turnaj", "configuration": {
            **config, "regulationPeriodCount": 1, "periodLabel": "Část"}})
    labels = ["Body", "Doskoky", "Asistence", "Minuty"] if basket else ["Góly", "Asistence", "Střely", "Minuty"]
    stats = [api("/statistic-definitions", {"sportId": key, "specification": {
        "name": label, "valueType": "DECIMAL" if label == "Minuty" else "INTEGER",
        "aggregation": "SUM", "minValue": "0"}}) for label in labels]
    return key, name, fmt["id"], stats


def rules(basket):
    win, loss, score = (2, 1, 20) if basket else (3, 0, 3)
    points = [{"outcome": outcome, "ending": ending, "points": value}
              for ending in (["REGULATION", "OVERTIME"] if basket else ["REGULATION"])
              for outcome, value in [("WIN", win), ("LOSS", loss)]]
    if not basket:
        points.append({"outcome": "DRAW", "ending": "REGULATION", "points": 1})
    return dict(headToHeadMissingPolicy="PLAYED_ONLY", headToHeadMeetingsPerPair=1,
                restartHeadToHeadOnSubgroup=False, pointRules=points,
                rankingCriteria=[{"priority": i, "metric": metric, "direction": "DESC"}
                                 for i, metric in enumerate(["POINTS", "SCORE_DIFFERENCE", "SCORE_FOR"], 1)],
                forfeitRules=[
                    dict(decision="FORFEIT_HOME", homeScore=0, awayScore=score, homePoints=0, awayPoints=win),
                    dict(decision="FORFEIT_AWAY", homeScore=score, awayScore=0, homePoints=win, awayPoints=0)])


def teams(index):
    key, name, fmt, stats = sports[index // 2]
    category = "mužů" if index % 2 else "U15"
    title = name + " " + category
    competition = api("/competitions", {"sportId": key, "name": title + " · krajská liga"})
    names = (["FK Podlesí", "Slovan Dubina", "TJ Sokol Lhota", "SK Vinohrady"] if index < 2 else
             ["BK Podlesí", "Sokoli Zámostí", "BC Východ", "Basket Lipová"])
    division = "Muži" if index % 2 else "U15"
    clubs = [api("/teams", {"sportId": key, "name": f"{label} {division}", "isClubTeam": i == 0})
             for i, label in enumerate(names)]
    base = 30 if index % 2 else 0
    roster = players[base:base+18] if index < 2 else players[base:base+2] + players[base+18:base+30]
    for year, season in enumerate(seasons):
        ids = [api("/team-seasons", {"teamId": club["id"], "seasonId": season["id"],
                                     "displayName": club["name"]})["id"]
               for club in (clubs[:1] if year == 2 else clubs)]
        if year == 2:
            break
        for player in roster:
            api(f"/team-seasons/{ids[0]}/player-memberships", {"playerId": player["id"], "validFrom": season["startsOn"]})
        for coach in [coaches[index], coaches[4 + index // 2]]:
            api(f"/team-seasons/{ids[0]}/coach-memberships", {"coachUserId": coach, "validFrom": season["startsOn"]})
        league = api("/competition-seasons", {"competitionId": competition["id"], "seasonId": season["id"],
            "matchFormatId": fmt, "configuration": rules(index >= 2)})["season"]
        for team in ids:
            league = api(f"/competition-seasons/{league['id']}/entries", {"version": league["version"], "teamSeasonId": team})
        rounds[year].append((title, ids, league["id"], stats, roster))

def publish(year, index, kind, day, draft=False, overnight=False):
    title, ids, league, stats, roster = rounds[year][index % 4]
    match = kind == "MATCH"
    training = ["Přihrávky v pohybu", "Kondiční příprava", "Obrana ve dvojici", "Rychlý protiútok", "Herní příprava"]
    label = {"TRAINING": training[index % len(training)], "OTHER": "Klubové soustředění", "MATCH": "Ligové utkání"}[kind]
    start = at(day, 13 + index % 6)
    body = {"seasonId": seasons[year]["id"], "type": kind, "teamSeasonIds": [ids[0]],
            "schedule": {"title": f"{label} · {title}", "location": "Hala Na Výsluní" if index % 4 > 1 else "Stadion Podlesí",
                         "startsAt": start.isoformat(), "endsAt": (start + timedelta(hours=25 if overnight else 2)).isoformat()}}
    if match:
        if year and index == 16:
            body["schedule"]["availabilityDeadline"] = at(DAY - timedelta(days=1)).isoformat()
        body["match"] = {"competitionSeasonId": league, "homeTeamSeasonId": ids[0],
                         "awayTeamSeasonId": ids[1 + (index // 4) % 3]}
    event = api("/events", body)["event"]
    path = "/events/" + event["id"]
    if draft:
        return event
    details = api(path + "/publish", {"version": event["version"]})
    if match and (not year or index < 13):
        entries = [dict(playerId=p["playerId"], version=p["version"], nomination="SELECTED")
                   for p in details["participants"][:3]]
        updated = api(path + "/nomination", {"version": details["event"]["version"], "entries": entries}, "PUT")
        details = api(path + "/nomination/publish", {"version": updated["event"]["version"]})
    return details


def score(details, index, year, correction=False):
    event = details["event"]
    basket = index % 4 >= 2
    path = "/matches/" + event["id"] + "/result-revisions"
    stats = rounds[year][index % 4][3]
    recorded = []
    for p in details["participants"]:
        if p["publishedNomination"] != "SELECTED":
            continue
        if not correction:
            api("/events/" + event["id"] + "/participants/" + p["playerId"] + "/attendance",
                {"version": p["version"], "attendance": "PRESENT", "played": True}, "PUT")
        for d in stats:
            value = ({"decimalValue": "12.5"} if d["current"]["specification"]["valueType"] == "DECIMAL"
                     else {"integerValue": str((index + len(recorded)) % 6)})
            recorded.append(dict(playerId=p["playerId"], statisticDefinitionId=d["id"],
                                 statisticDefinitionVersionId=d["current"]["id"], **value))
    history = api(path)
    values = [(21, 19), (20, 20), (20, 20), (20, 20)] if basket else [(1, 0), (0 if correction else 1, 1)]
    result = {"decision": "REGULAR", "ending": "REGULATION",
              "parts": [dict(phase="REGULATION", homeScore=h, awayScore=a) for h, a in values]}
    if not year and index == 17:
        result = {"decision": "FORFEIT_AWAY", "parts": []}
        recorded = []
    draft = api(path + "/draft", {"matchVersion": history["matchVersion"],
                "supersedesRevisionId": history["latestFinalRevisionId"],
                "correctionReason": REASON if correction or not recorded else None,
                "result": result, "statistics": recorded}, "PUT")
    if year and index in (10, 11):
        return
    confirmed = api(path + "/" + draft["draft"]["id"] + "/confirm", {"matchVersion": draft["matchVersion"]})
    if year and index == 12:
        api(path + "/annul", {"matchVersion": confirmed["matchVersion"],
            "supersedesRevisionId": confirmed["active"]["id"], "correctionReason": REASON})


def chat(year, index, count):
    coach = signed_in("trener-" + str(index % 4 + 1))
    title, ids, _, _, roster = rounds[year][index % 4]
    members = [p["user"] for p in roster if "user" in p][:3]
    conversation = coach("/conversations", {"teamSeasonId": ids[0], "title": title + (" · Doprava" if index >= 4 else " · Rozpis"),
                                             "participantIds": members[:1 if index >= 4 else 3]})["conversation"]
    path = "/conversations/" + conversation["id"]
    messages = [
        "V sobotu začínáme o půl hodiny dřív.", "Sejdeme se u hlavního vchodu.",
        "Vezměte si prosím oba dresy.", "Kdo potřebuje odvoz, napište mi dnes večer.",
        "Na cestu zpět máme ještě dvě místa.", "Rozpis na příští týden najdete v kalendáři.",
        "Ve středu se zaměříme na přihrávky.", "Ve čtvrtek je volno.",
        "Na pátek si přibalte švihadlo.", "Díky všem za potvrzení účasti.",
    ]
    for number in range(count):
        if index == 6 and number == 4:
            coach(path + "/participants", {"userId": members[1]})
        coach(path + "/messages", {"id": str(uuid.uuid4()), "body": messages[number % len(messages)]})


def schedule(year):
    print("Season", year, flush=True)
    day = DAY - timedelta(days=155)
    if year:
        advance(DAY - timedelta(days=73))
    games = []
    for i in range(18):
        date = day + timedelta(days=i*3) if not year else DAY + timedelta(days=i-13 if i >= 14 else i-15)
        games.append(publish(year, i, "MATCH", date))
    sessions = []
    if year:
        months = [datetime.fromisoformat(g["event"]["schedule"]["startsAt"].replace("Z", "+00:00"))
                  .astimezone(ZONE).date().replace(day=1) for g in games]
        month = max(set(months), key=lambda candidate: (months.count(candidate), candidate))
        inside = months.count(month)
        print("Month with 61 starts", month, flush=True)
    for i in range(30 if not year else 54):
        kind = "TRAINING" if i < (24 if not year else 48) else "OTHER"
        if year:
            # Put exactly 61 events into the busier of the two months.
            date = month + timedelta(days=i % 27) if i < 61 - inside else DAY + timedelta(days=35 + i % 6)
        else:
            date = day + timedelta(days=i * 2)
        sessions.append(publish(year, i, kind, date, draft=year and i in (52, 53), overnight=i == 49))
    if year:
        cancel = games[13]["event"]
        api("/events/" + cancel["id"] + "/cancel", {"version": cancel["version"]})
        for i in range(7):
            chat(year, i, 110 if i == 0 else 10)
    else:
        chat(year, 1, 10)
    advance(DAY if year else DAY - timedelta(days=76))
    for i, details in enumerate(games[:13 if year else 18]):
        score(details, i, year)
        if year and i in (0, 1, 4):
            score(details, i, year, True)
    for i, details in enumerate(sessions):
        if "event" not in details:
            continue
        event = details["event"]
        if datetime.fromisoformat(event["schedule"]["endsAt"].replace("Z", "+00:00")) >= at(DAY):
            continue
        path = "/events/" + event["id"]
        if i == 0:
            for n, p in enumerate(details["participants"]):
                status = "PRESENT" if n < 14 else "LATE" if n == 14 else "ABSENT"
                api(path + "/participants/" + p["playerId"] + "/attendance", {"version": p["version"], "attendance": status}, "PUT")
        api(path + "/complete", {"version": api(path)["event"]["version"]})
    if not year:
        api("/seasons/" + seasons[year]["id"] + "/archive", {})
    else:
        event = games[16]["event"]
        path = "/events/" + event["id"]
        for n, p in enumerate(games[16]["participants"][:15]):
            api(path + "/participants/" + p["playerId"] + "/availability", {"version": p["version"],
                "availability": "AVAILABLE" if n < 12 else "UNAVAILABLE", "reason": REASON}, "PUT")
        current = api(path)
        entries = [dict(playerId=p["playerId"], version=p["version"], nomination="RESERVE" if i == 11 else "SELECTED")
                   for i, p in enumerate(current["participants"][:12])]
        updated = api(path + "/nomination", {"version": current["event"]["version"], "entries": entries}, "PUT")
        api(path + "/nomination/publish", {"version": updated["event"]["version"]})


def finance():
    print("Fees", flush=True)
    for i in range(80):
        offset = -5 if i < 50 else 0 if i < 55 else 4 if i < 65 else 21
        fee = api("/fees", {"personId": players[i % 60]["personId"], "seasonId": seasons[1]["id"],
            "title": "Členský příspěvek" if i < 60 else "Soustředění", "amount": "1000", "currency": "CZK",
            "dueOn": (DAY + timedelta(days=offset)).isoformat()})
        path = "/fees/" + fee["id"]
        if i < 60:
            key = str(uuid.uuid4())
            api(path + "/payments", {"id": key, "amount": "1000" if i < 40 else "400",
                "paidOn": DAY.isoformat(), "assessmentVersion": fee["version"]})
            if i >= 55:
                api("/payments/" + key + "/cancel", {"cancellationReason": REASON,
                    "assessmentVersion": api(path)["assessment"]["version"]})
        if i >= 75:
            api(path + "/cancel", {"assessmentVersion": fee["version"]})
    total = api("/fees")["totals"][0]
    assert [float(total[k]) for k in ("amount", "paidAmount", "balance")] == [75000, 46000, 29000]
    assert int(api("/fees/search", {"page": 0, "size": 20, "overdue": True})["assessments"]["totalElements"]) == 10



advance(DAY - timedelta(days=190))
api = Client()
api("/auth/register", account("spravce"))
api("/auth/login", credentials["spravce"])
api("/me/person", {"privacyAcknowledged": True, **contacts(), "firstName": "Jana", "lastName": "Fialová"})
api("/club/setup", {"token": os.environ["DEMO_SETUP"]})
print("People", flush=True)
coaches, parents, players = create_people()
seasons = [api("/seasons", {"name": name, "startsOn": (DAY + timedelta(days=start)).isoformat(),
                            "endsOn": (DAY + timedelta(days=end)).isoformat()})
           for name, start, end in [("Jarní liga", -200, -75), ("Klubová sezóna", -75, 120), ("Příští sezóna", 120, 310)]]
sports = [sport(i) for i in range(2)]
rounds = [[], []]
for index in range(4):
    print("Team", index, flush=True)
    teams(index)
schedule(0)
for _, _, _, stats in sports:
    first = stats[0]
    latest = next(d for d in api("/statistic-definitions")["items"] if d["id"] == first["id"])
    stats[0] = api("/statistic-definitions/" + first["id"] + "/versions", {
        "version": latest["version"], "specification": {
            **latest["current"]["specification"], "name": latest["current"]["specification"]["name"] + " v utkání"}})
schedule(1)
finance()
(OUT / "accounts.json").write_text(json.dumps(credentials, indent=2), encoding="utf-8")
print("Demo ready", flush=True)
