#!/usr/bin/env bash
# Run from the repository root. Only a disposable directory is mounted.
set -euo pipefail
help=$(mktemp -d)
image="club-help-test-$(basename "$help" | tr A-Z a-z)"
container=""
cleanup() {
  if [[ -n "$container" ]]; then docker stop "$container" >/dev/null || true; fi
  docker image rm "$image" >/dev/null 2>&1 || true
  rm -f "$help/first.json" "$help/second.json"
  rmdir "$help"
}
trap cleanup EXIT
chmod 755 "$help"
umask 022
docker build -q -f frontend/Dockerfile -t "$image" .
printf '%s\n' '{"title":"First","audience":["guest"],"order":1,"steps":["Before"]}' > "$help/first.json"
container=$(docker run --rm -d --network none -v "$help:/app/help:ro" "$image")
check() {
  docker exec "$container" node -e '
    fetch("http://127.0.0.1:3000/help/content")
      .then(r => r.json())
      .then(chapters => {
        const actual = chapters.map(c => c.steps[0]).join(",");
        if (actual !== process.argv[1]) throw new Error(actual);
      });' "$1"
}
for _ in {1..20}; do
  if check Before 2>/dev/null; then break; fi
  sleep 1
done
check Before
printf '%s\n' '{"title":"First","audience":["guest"],"order":1,"steps":["After"]}' > "$help/first.json"
printf '%s\n' '{"title":"Second","audience":["coach"],"order":2,"steps":["Added"]}' > "$help/second.json"
check After,Added
