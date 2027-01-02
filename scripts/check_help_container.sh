#!/usr/bin/env bash
# Run from the repository root. Only a disposable directory is mounted.
set -euo pipefail
help=$(mktemp -d)
image="club-help-test-$(basename "$help" | tr A-Z a-z)"
container=""
cleanup() {
  if [[ -n "$container" ]]; then docker stop "$container" >/dev/null || true; fi
  docker image rm "$image" >/dev/null 2>&1 || true
  rm -f "$help/first.json" "$help/first.md" "$help/second.md"
  rmdir "$help"
}
trap cleanup EXIT
chmod 755 "$help"
umask 022
docker build -q -f frontend/Dockerfile -t "$image" .
docker run --rm --network none "$image" node -e '
  const fs = require("node:fs");
  const expected = process.argv.slice(1).map(file => file.split("/").pop().replace(/\.md$/, "")).sort();
  const server = require("node:child_process").spawn("node", ["server.js"]);
  (async () => {
    try {
      for (let attempt = 0; attempt < 30; attempt++) {
        const response = await fetch("http://127.0.0.1:3000/help/content").catch(() => null);
        if (response) {
          const ids = (await response.json()).map(chapter => chapter.id).sort();
          require("node:assert/strict").deepEqual(ids, expected);
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      throw Error("Help endpoint did not start");
    } finally { server.kill(); }
  })();' frontend/help/*.md
printf '%s\n' '{"title":"First","audience":["guest"],"order":1,"steps":["Before"]}' > "$help/first.json"
container=$(docker run --rm -d --network none -v "$help:/app/help:ro" "$image")
check() {
  docker exec "$container" node -e '
    fetch("http://127.0.0.1:3000/help/content")
      .then(r => r.json())
      .then(chapters => {
        const actual = chapters.map(c => c.markdown ?? c.steps[0]).join(",");
        if (actual !== process.argv[1]) throw new Error(actual);
      });' "$1"
}
for _ in {1..20}; do
  if check Before 2>/dev/null; then break; fi
  sleep 1
done
check Before
printf '%s\n' '{"title":"First","audience":["guest"],"order":1,"steps":["After"]}' > "$help/first.json"
printf '%s\n' '---' 'order: 2' 'audience: coach' 'section: Sport' '---' '' '# Second' '' 'Added' > "$help/second.md"
check After,Added
printf '%s\n' '---' 'order: 1' 'audience: guest' '---' '' '# First' '' 'Markdown wins' > "$help/first.md"
check 'Markdown wins,Added'
printf '%s\n' 'Edited in place' >> "$help/second.md"
check $'Markdown wins,Added\nEdited in place'
