"""Run from the repo root: python scripts/check_recovery.py (Docker Compose, GnuPG, requests)."""
import io
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
from datetime import date, timedelta
from uuid import uuid4

import requests


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def run(*cmd, data=b"", timeout=240, expect_error=False):
    result = sp.run(cmd, input=data, capture_output=True, timeout=timeout)
    if expect_error:
        check(result.returncode != 0, "Invalid keys allowed startup")
        return result.stdout + result.stderr
    if result.returncode:
        # Never echo command arguments, keys, row values or SQL errors containing data.
        raise RuntimeError(f"{Path(cmd[0]).name} {cmd[1]} exited {result.returncode}")
    return result.stdout


class Stack:
    def __init__(self, project):
        self.project = project
        self.cmd = ["docker", "compose", "--env-file", ".env.example", "-p", project,
                    "-f", "docker-compose.yml", "-f", "deploy/compose.roles.yml",
                    "-f", "deploy/compose.recovery-test.yml"]

    def compose(self, *args, **kwargs):
        return run(*self.cmd, *args, **kwargs)

    def start_db(self):
        self.compose("up", "--wait", "--no-build", "--pull", "never", "db")
        self.compose("run", "--rm", "--no-deps", "-T", "roles")

    def start(self, version):
        os.environ["CLUB_KEY_VERSION"] = str(version)
        self.compose("up", "--no-build", "--pull", "never", "--wait", "--no-deps",
                     "--force-recreate", "backend")
        address = self.compose("port", "backend", "8080").decode().strip()
        check(address.startswith("127.0.0.1:"), "Expected loopback port")
        self.url = "http://" + address + "/api"

    def migrate(self):
        for service in ("migrate", "grants"):
            self.compose("run", "--rm", "--no-deps", "-T", service)

    def key_job(self, script, data=b""):
        return self.compose("run", "--rm", "-T", "--no-deps", "--entrypoint", "sh",
                            "migrate", "-ec", "cd /home/app/.sport-club; " + script, data=data)

    def sql(self, sql, *args):
        return self.compose("exec", "-T", "db", "psql", "-XqAt", "-U", "sport_club",
                            "-d", "sport_club", "-v", "ON_ERROR_STOP=1", *args,
                            data=sql.encode()).decode().strip()

    def snapshot(self):
        # Compare every row, including exact ciphertext, before the first login on B.
        sql = r"""SELECT format('SELECT %L, to_jsonb(t) FROM %I t ORDER BY to_jsonb(t)::text',
                               tablename, tablename)
                 FROM pg_tables WHERE schemaname='public' ORDER BY tablename
                 \gexec"""
        return self.sql(sql)

    def privileges(self):
        check(self.sql("""SELECT rolsuper, has_schema_privilege(rolname,'public','CREATE'),
            has_table_privilege(rolname,'messages','DELETE'),
            has_table_privilege(rolname,'messages','INSERT'),
            has_table_privilege(rolname,'flyway_schema_history','UPDATE')
            FROM pg_roles WHERE rolname='club_app'""") == "f|f|f|t|f", "DB privileges")

    def bad_keys(self):
        for version, key in [(1, "messages.key"), (2, "messages-v2.key")]:
            for missing in (True, False):
                print("Negative startup", version, "missing" if missing else "wrong", flush=True)
                # The actual key volume is read-only. Change only a throwaway copy.
                action = "rm " + key if missing else "head -c 32 /dev/urandom > " + key
                script = ("mkdir /tmp/test-home; cp -R /home/app/.sport-club /tmp/test-home/; "
                          "cd /tmp/test-home/.sport-club; " + action +
                          "; exec java -Duser.home=/tmp/test-home -jar /app/app.jar")
                log = self.compose("run", "--rm", "--no-deps", "-T", "--entrypoint", "sh",
                                   "backend", "-ec", script, expect_error=True, timeout=100)
                expected = (f"Cannot load key for MESSAGES version {version}".encode()
                            if missing else b"Message encryption or authentication failed")
                check(expected in log and b"Started SpringProjectTemplateApplication" not in log,
                      "Unexpected startup failure")


class Api:
    def __init__(self, stack, credentials=None):
        self.url = stack.url
        self.session = requests.Session()
        self.session.trust_env = False
        if credentials:
            self.call("/auth/login", credentials)

    def call(self, path, body=None, method=None, status=None):
        headers = {}
        if body is not None:
            token = self.call("/auth/csrf")
            headers[token["headerName"]] = token["token"]
        response = self.session.request(method or ("GET" if body is None else "POST"),
                                        self.url + path, json=body, headers=headers,
                                        allow_redirects=False, timeout=20)
        check(response.status_code in ((status,) if status else (200, 201, 204)),
              f"{path}: HTTP {response.status_code}")
        if response.content and response.ok:
            return response.json()


def contact(index):
    return dict(firstName="Test", lastName="Recovery", birthDate="2001-01-01",
                email=f"person{index}@example.invalid", phone=f"+4207770000{index:02}")


def credentials(name):
    return dict(username=name + "-" + secrets.token_hex(4), password=str(uuid4()))


def seed(stack):
    admin, parent, child = [credentials(n) for n in ("admin", "parent", "child")]
    Api(stack).call("/auth/register", admin)
    api = Api(stack, admin)
    call = api.call
    owner = call("/me/person", dict(contact(1), privacyAcknowledged=True))
    call("/club/setup", {"token": os.environ["CLUB_SETUP_TOKEN"]})
    actor = call("/auth/me")["id"]
    today = date.today()
    start = str(today - timedelta(days=14))
    season = call("/seasons", dict(name="Test", startsOn=start, endsOn=str(today + timedelta(days=60))))["id"]
    sport = call("/sports", dict(code="TEST", name="Test"))["id"]
    team = call("/teams", dict(sportId=sport, name="Test", isClubTeam=True))["id"]
    ts = call("/team-seasons", dict(teamId=team, seasonId=season, displayName="Test"))["id"]
    call(f"/team-seasons/{ts}/coach-memberships", dict(coachUserId=actor, validFrom=start))
    player = call("/players", dict(person=contact(2)))
    pid = player["id"]
    call(f"/team-seasons/{ts}/player-memberships", dict(playerId=pid, validFrom=start))
    guardian = call("/persons", contact(3))["id"]
    call("/admin/users", dict(**parent, personId=guardian, accountType="STANDARD"))
    call(f"/players/{pid}/guardians/{guardian}", dict(reason="Test"), "PUT")
    child_id = call("/admin/users", dict(**child, personId=player["personId"], accountType="CHILD"))["id"]
    call(f"/admin/users/{child_id}/activate", dict(reason="Test"))
    fee = call("/fees", dict(personId=player["personId"], seasonId=season, title="Test",
                             amount="250", currency="CZK", dueOn=str(today + timedelta(days=35))))
    call(f"/fees/{fee['id']}/payments", dict(id=str(uuid4()), amount="100",
         paidOn=str(today - timedelta(days=1)), reference="Test", assessmentVersion=fee["version"]))
    event = uuid4()
    stack.sql(f"""BEGIN;
      INSERT INTO events(id,season_id,type,title,starts_at,ends_at,status,created_by)
      VALUES ('{event}','{season}','TRAINING','Test',now()-interval '2 hours',
              now()-interval '1 hour','PUBLISHED','{actor}');
      INSERT INTO event_teams VALUES ('{event}','{ts}');
      INSERT INTO event_participants(event_id,player_id,team_season_id,attendance,attendance_by,attendance_at)
      VALUES ('{event}','{pid}','{ts}','PRESENT','{actor}',now());
      COMMIT;""")
    return dict(admin=admin, parent=parent, child=child, owner=owner["id"], guardian=guardian,
                child_id=child_id, player=pid, season=season, ts=ts, actor=actor, chats=[])


def add_data(stack, state, index):
    call = Api(stack, state["admin"]).call
    if index > 1:
        call("/persons/" + state["guardian"], contact(index + 2), "PUT")
    title = f"Zkouška {index}"
    cid = call("/conversations", dict(teamSeasonId=state["ts"], title=title,
               participantIds=[state["child_id"]]))["conversation"]["id"]
    msg = str(uuid4())
    call(f"/conversations/{cid}/messages", dict(id=msg, body=f"Zpráva {index}"))
    state["chats"].append(cid)
    version = min(index, 2)
    result = stack.sql(f"""SELECT email LIKE 'g{version}:%', phone LIKE 'g{version}:%',
        (SELECT title LIKE 'g{version}:%' FROM conversations WHERE id='{cid}'),
        (SELECT body LIKE 'g{version}:%' FROM messages WHERE id='{msg}')
        FROM persons WHERE id='{state["guardian"]}'""")
    check(result == "t|t|t|t", "Wrong encryption version")


def verify(stack, state):
    stack.privileges()
    for role, index in [("admin", 1), ("child", 2), ("parent", len(state["chats"]) + 2)]:
        call = Api(stack, state[role]).call
        profile = call("/me/person")
        check(all(profile[k] == v for k, v in contact(index).items()), "Profile " + role)
        if role == "parent":
            fees = call(f"/me/children/{state['player']}/fees")["assessments"]["items"]
            check(len(fees) == 1 and float(fees[0]["balance"]) == 150, "Parent fee access")
            continue
        if role == "child":
            call("/me/fees", status=403)
        for i, cid in enumerate(state["chats"], 1):
            path = "/conversations/" + cid
            check(call(path)["conversation"]["title"] == f"Zkouška {i}", "Title")
            check(call(path + "/messages")["items"][0]["body"] == f"Zpráva {i}", "Message")


def minimize(stack, state):
    call = Api(stack, state["admin"]).call
    ids = [call("/persons", contact(i))["id"] for i in range(10, 15)]
    account, player, guardian, payer, free = ids
    call("/admin/users", dict(**credentials("member"), personId=account, accountType="STANDARD"))
    call("/players", dict(personId=player))
    call(f"/players/{state['player']}/guardians/{guardian}", dict(reason="Test"), "PUT")
    call("/fees", dict(personId=payer, seasonId=state["season"], title="Test", amount="100",
                        currency="CZK", dueOn=str(date.today() + timedelta(days=40))))
    script = Path("deploy/minimize-person.sql").read_text(encoding="utf8")

    def snapshot():
        return stack.sql("""SELECT to_jsonb(p) FROM persons p ORDER BY id;
            SELECT to_jsonb(a) FROM audit_log a WHERE action='PERSON_MINIMIZED' ORDER BY id;""")

    original = snapshot()
    for person in ids:
        stack.sql(script, "-v", f"person_id={person}", "-v", f"apply={person != free}")
        check(snapshot() == original, "Protected person or dry run modified data")
    args = ("-v", f"person_id={free}", "-v", "apply=true")
    stack.sql(script, *args)
    after = snapshot()
    check(stack.sql(f"""SELECT first_name='Bývalý' AND last_name='Člen'
        AND num_nonnulls(email,phone,birth_date)=0 FROM persons WHERE id='{free}'""") == "t",
          "Person minimization")
    stack.sql(script, *args)
    check(after == snapshot(), "Duplicate minimization")
    audit = json.loads(stack.sql("SELECT to_jsonb(a) FROM audit_log a WHERE action='PERSON_MINIMIZED'"))
    check(audit["entity_key"] == {"id": free} and audit["reason"] == "Approved data minimization"
          and not any(v in str(audit) for v in contact(14).values()), "Unexpected audit contents")
    print("PASS four separate exclusions, dry run, minimization, repeat and audit", flush=True)


def gpg_setup(tmp):
    gpg = os.environ.get("CLUB_GPG") or shutil.which("gpg")
    if not gpg and os.name == "nt":
        gpg = r"C:\Program Files\Git\usr\bin\gpg.exe"
    if not gpg or not Path(gpg).is_file():
        raise SystemExit("Install GnuPG or set CLUB_GPG to its executable")
    os.environ["CLUB_GPG"] = gpg
    os.environ["PATH"] = str(Path(gpg).parent) + os.pathsep + os.environ["PATH"]
    home = tmp / "g"
    home.mkdir(mode=0o700)
    path = home.as_posix()
    if os.name == "nt" and "git/usr/bin" in gpg.replace("\\", "/").lower():
        path = "/" + path[0].lower() + path[2:]
    os.environ["GNUPGHOME"] = path
    for name in ("data", "keys"):
        run(gpg, "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
            "--quick-generate-key", f"Test {name} <{name}@example.invalid>", "rsa2048", "encr", "1d")
    ids = [line.split(":")[9] for line in run(gpg, "--with-colons", "--list-keys").decode().splitlines()
           if line.startswith("fpr:")]
    check(len(ids) == 2, "Temporary test recipients")
    return ids


def restore(stack, tmp):
    def decrypt(kind):
        archive, = (tmp / kind).glob("*.gpg")
        return run(os.environ["CLUB_GPG"], "--batch", "--decrypt", str(archive))

    stack.start_db()
    check(stack.sql("SELECT count(*) FROM pg_tables WHERE schemaname='public'") == "0", "Nonempty target")
    archive = decrypt("keys")
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        names = {f"./{name}{v}.key" for name in ("messages", "phone", "email", "title") for v in ("", "-v2")}
        check(set(tar.getnames()) == names and all(m.isfile() and m.size == 32 for m in tar),
              "Invalid key backup")
    stack.key_job('test -z "$(ls -A)" && tar xf -', archive)
    # Restore the original owners so that Flyway can continue with club_migration.
    stack.compose("exec", "-T", "db", "pg_restore", "-U", "sport_club", "-d", "sport_club",
                  "--single-transaction", "--no-acl", data=decrypt("data"))
    stack.migrate()


def exercise(a, b, tmp, ids):
    print("A: provisioning", flush=True)
    a.start_db()
    a.migrate()
    a.start(1)
    state = seed(a)
    add_data(a, state, 1)
    verify(a, state)
    minimize(a, state)
    print("A: rotating", flush=True)
    a.compose("stop", "backend")
    a.key_job("sh /prepare-keys.sh 2")
    a.start(2)
    verify(a, state)
    add_data(a, state, 2)
    a.start(2)
    verify(a, state)
    print("PASS rotation, V1 and V2 after restart", flush=True)
    before = a.snapshot()
    run(sys.executable, "scripts/secure_backup.py", a.project, "backup", tmp / "data", tmp / "keys", *ids)
    a.compose("down", "-v")
    print("B: restoring from encrypted archives after deleting A", flush=True)
    restore(b, tmp)
    check(before == b.snapshot(), "Restored database differs")
    print("PASS complete row comparison", flush=True)
    b.start(2)
    verify(b, state)
    add_data(b, state, 3)
    b.start(2)
    verify(b, state)
    print("PASS restored logins, access, messages, profiles and new writes", flush=True)
    b.bad_keys()
    verify(b, state)
    print("PASS invalid keys rejected and actual key volume unchanged", flush=True)


def main():
    os.chdir(Path(__file__).resolve().parents[1])
    Path(".verification").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=".verification") as directory:
        tmp = Path(directory).resolve()
        name = "recovery-" + secrets.token_hex(6)
        image = name + ":local"
        os.environ.update(RECOVERY_IMAGE=image, POSTGRES_DB="sport_club", POSTGRES_USER="sport_club",
                          POSTGRES_PASSWORD=secrets.token_hex(24), APP_DB_PASSWORD=secrets.token_hex(24),
                          MIGRATION_DB_PASSWORD=secrets.token_hex(24), CLUB_SETUP_TOKEN=secrets.token_hex(24),
                          SESSION_COOKIE_SECURE="false", CLUB_KEY_VERSION="1")
        a, b = Stack(name + "-a"), Stack(name + "-b")
        try:
            ids = gpg_setup(tmp)
            run("docker", "build", "-q", "-t", image, "-f", "backend/Dockerfile", ".", timeout=600)
            exercise(a, b, tmp, ids)
        finally:
            print("Cleaning isolated test projects", flush=True)
            for stack in (a, b):
                sp.run([*stack.cmd, "down", "-v"], stdout=sp.DEVNULL, stderr=sp.DEVNULL)
            sp.run(["docker", "image", "rm", image], capture_output=True)
            if os.environ.get("GNUPGHOME") and (tmp / "g").exists():
                sp.run(["gpgconf", "--kill", "gpg-agent"], capture_output=True)


if __name__ == "__main__":
    main()
