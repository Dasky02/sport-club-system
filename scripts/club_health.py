"""Local, read-only Compose checks. No request bodies, log lines or account data in output."""
import argparse
from pathlib import Path
import subprocess
import time

parser = argparse.ArgumentParser()
parser.add_argument("project", help="Exact Docker Compose project name")
parser.add_argument("backup", type=Path, help="Local pg_dump -Fc archive")
args = parser.parse_args()


def docker(*command, **kwargs):
    return subprocess.run(["docker", *command], capture_output=True, timeout=30, check=True, **kwargs)


def inspect():
    ids = {}
    for service in ("db", "backend", "frontend"):
        matches = docker("ps", "-q", "--filter", "label=com.docker.compose.project=" + args.project,
                         "--filter", "label=com.docker.compose.service=" + service).stdout.split()
        if len(matches) != 1:
            raise SystemExit(f"{service}: expected one running container")
        ids[service] = matches[0].decode()
        if docker("inspect", "-f", "{{.State.Health.Status}}", ids[service]).stdout.strip() != b"healthy":
            raise SystemExit(f"{service}: unhealthy")
    started = time.monotonic()
    docker("exec", ids["backend"], "curl", "--max-time", "10", "-fsS", "http://localhost:8080/api/actuator/health")
    print(f"health_ms={1000 * (time.monotonic() - started):.0f}")
    logs = docker("logs", "--since", "75m", ids["backend"])
    lines = logs.stdout + logs.stderr
    reminders = b"Fee reminder delivery committed" in lines
    errors = lines.count(b"HTTP 500 operation=")
    print(f"reminders_committed_75m={reminders} internal_errors_75m={errors}")
    missing = docker("exec", ids["db"], "sh", "-c",
                     'psql -XAt -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"', "check",
                     "SELECT count(*) FROM notifications WHERE type='FEE_UNDELIVERABLE' "
                     "AND created_at >= now() - interval '24 hours'").stdout
    print(f"undeliverable_24h={int(missing)}")
    age = (time.time() - args.backup.stat().st_mtime) / 3600
    with args.backup.open("rb") as backup:
        catalog = docker("exec", "-i", ids["db"], "pg_restore", "--list", stdin=backup).stdout
    valid = b"TABLE DATA public flyway_schema_history " in catalog and 0 <= age < 24
    print(f"backup_age_hours={age:.1f} recent_catalog={valid}")
    return reminders and errors == 0 and valid and not int(missing)


try:
    raise SystemExit(0 if inspect() else 1)
except (OSError, ValueError, subprocess.SubprocessError) as error:
    raise SystemExit(f"Health probe failed ({type(error).__name__})") from None
