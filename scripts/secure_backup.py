"""Offline GnuPG backup of a named Compose installation. Never print credentials."""
import argparse
import os
from pathlib import Path
import re
import subprocess as sp
from datetime import datetime, timezone

GPG = os.getenv("CLUB_GPG", "gpg")


def container(project, service):
    ids = sp.check_output(["docker", "ps", "--filter", f"label=com.docker.compose.project={project}",
                           "--filter", f"label=com.docker.compose.service={service}", "--format", "{{.ID}}"],
                          text=True).split()
    if len(ids) != 1:
        raise SystemExit(f"Expected one running {service} for {project}")
    return ids[0]


def encrypt(command, recipient, path):
    if not re.fullmatch(r"[a-fA-F0-9]{40}|[a-fA-F0-9]{64}", recipient):
        raise SystemExit("Supply a verified full GPG fingerprint")
    if path.exists():
        raise SystemExit("Backup already exists")
    temporary = path.with_suffix(".partial")
    with temporary.open("xb") as output, sp.Popen(command, stdout=sp.PIPE) as source:
        try:
            result = sp.run([GPG, "--batch", "--no-auto-key-locate", "--trust-model", "always",
                             "--encrypt", "--recipient", recipient, "--output", "-"],
                            stdin=source.stdout, stdout=output)
        finally:
            source.stdout.close()
        if source.wait() or result.returncode:
            raise SystemExit("Backup failed. Do not use partial files.")
    temporary.rename(path)


def backup(args):
    db = container(args.project, "db")
    backend = container(args.project, "backend")
    if args.database_dir.resolve() == args.keys_dir.resolve() or args.db_recipient.upper() == args.keys_recipient.upper():
        raise SystemExit("Use separate storage and distinct GPG recipients")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for directory in (args.database_dir, args.keys_dir):
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = f"{args.project}-{stamp}"
    encrypt(["docker", "exec", backend, "sh", "-ec",
             'cd /home/app/.sport-club && test -s messages.key && test -s email.key && '
             'test -s phone.key && test -s title.key && tar cf - ./*.key'],
            args.keys_recipient, args.keys_dir / (name + ".keys.gpg"))
    encrypt(["docker", "exec", db, "sh", "-ec",
             'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-acl'],
            args.db_recipient, args.database_dir / (name + ".dump.gpg"))
    print("Encrypted backup completed", name)


def restore(args):
    # Only import into a brand new database. Never overwrite an existing installation.
    db = container(args.project, "db")
    if not re.fullmatch(r"restore_[a-z0-9_]{1,48}", args.name):
        raise SystemExit("Use a new database name starting with restore_")
    # Verify the complete encrypted stream before passing any SQL to PostgreSQL.
    sp.run([GPG, "--batch", "--decrypt", str(args.archive.resolve())], stdout=sp.DEVNULL, check=True)
    sp.run(["docker", "exec", db, "sh", "-ec", 'createdb -U "$POSTGRES_USER" "$1"', "restore", args.name], check=True)
    with sp.Popen([GPG, "--batch", "--decrypt", str(args.archive.resolve())], stdout=sp.PIPE) as source:
        try:
            result = sp.run(["docker", "exec", "-i", db, "sh", "-ec",
                             'pg_restore -U "$POSTGRES_USER" -d "$1" --no-owner --no-acl --single-transaction',
                             "restore", args.name], stdin=source.stdout)
        finally:
            source.stdout.close()
        if source.wait() or result.returncode:
            raise SystemExit("Restore failed. Discard the isolated target.")
    print("Restored database for verification", args.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project")
    actions = parser.add_subparsers(required=True)
    save = actions.add_parser("backup")
    save.add_argument("database_dir", type=Path)
    save.add_argument("keys_dir", type=Path)
    save.add_argument("db_recipient")
    save.add_argument("keys_recipient")
    save.set_defaults(action=backup)
    load = actions.add_parser("restore")
    load.add_argument("archive", type=Path)
    load.add_argument("name")
    load.set_defaults(action=restore)
    options = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", options.project):
        parser.error("Invalid Compose project")
    options.action(options)
