"""Run a verified DemoExport dump as a private localhost Compose project."""
import argparse
import os
from pathlib import Path
import re
import secrets
import subprocess

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("export", type=Path, help="Directory created by DemoExport")
parser.add_argument("action", choices=["start", "stop"])
parser.add_argument("--load-profile", action="store_true", help="Expand the disposable copy for load testing")
parser.add_argument("--web", type=int, default=13089)
parser.add_argument("--api", type=int, default=18089)
args = parser.parse_args()
folder = args.export.resolve()
if folder.parent != (ROOT / ".verification").resolve() or not re.fullmatch(r"demo-[a-f0-9-]{36}", folder.name):
    parser.error("Expected .verification/demo-<UUID>")
if not all((folder / name).is_file() for name in ("demo.dump", "counts.txt", "accounts.json")):
    parser.error("Export incomplete")
if not 1024 <= args.web <= 65535 or not 1024 <= args.api <= 65535 or args.web == args.api:
    parser.error("Choose two distinct local ports")
project = "club-" + folder.name
env = dict(os.environ, POSTGRES_DB="demo", POSTGRES_USER="demo", POSTGRES_PASSWORD=secrets.token_hex(32),
           CLUB_SETUP_TOKEN="", SESSION_COOKIE_SECURE="false", BACKEND_HOST_PORT=str(args.api),
           FRONTEND_HOST_PORT=str(args.web), CORS_ALLOWED_ORIGINS=f"http://localhost:{args.web}",
           NEXT_PUBLIC_API_URL=f"http://localhost:{args.api}/api")


def compose(*command, **kwargs):
    return subprocess.run(["docker", "compose", "--env-file", ".env.example", "-p", project,
                           "-f", "docker-compose.yml", *command], cwd=ROOT, env=env, check=True, **kwargs)


if args.action == "stop":
    compose("down", "-v")
else:
    volumes = subprocess.check_output(["docker", "volume", "ls", "-q", "--filter",
                                       "label=com.docker.compose.project=" + project])
    if volumes.strip() or compose("ps", "-aq", capture_output=True).stdout.strip():
        parser.error("Demo already exists. Stop the disposable demo first.")
    compose("up", "-d", "--wait", "db")
    with (folder / "demo.dump").open("rb") as dump:
        compose("exec", "-T", "db", "pg_restore", "-U", "demo", "-d", "demo", "--no-owner",
                "--no-privileges", "--exit-on-error", "--single-transaction", stdin=dump)
    if args.load_profile:
        with (ROOT / "scripts/demo_load.sql").open("rb") as sql:
            compose("exec", "-T", "db", "psql", "-v", "ON_ERROR_STOP=1", "-U", "demo", "-d", "demo", stdin=sql)
    compose("up", "-d", "--wait", "--build", "frontend")
    print(f"http://localhost:{args.web} — {folder / 'accounts.json'}")
