#!/usr/bin/env bash
set -euo pipefail
RUNNER_TEMP=${RUNNER_TEMP:-/tmp}
project=${1:?Specify desktop or mobile}
[[ "$project" == mobile || "$project" == desktop ]]
export E2E_SETUP_PROJECT="$project"
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export CLUB_SETUP_TOKEN="$(openssl rand -hex 32)"
export E2E_SETUP_TOKEN="$CLUB_SETUP_TOKEN"
export CORS_ALLOWED_ORIGINS=http://localhost:3000
export NEXT_PUBLIC_API_URL=http://localhost:8080/api
export FRONTEND_HOST_PORT=3000 BACKEND_HOST_PORT=8080 SESSION_COOKIE_SECURE=false
compose=(docker compose --env-file .env.example -p "club-ci-$project-$$")
cleanup() { "${compose[@]}" down -v; }
trap cleanup EXIT
"${compose[@]}" build
specs=(club-setup calendar fees conversations match-results two-sport-competition-flow)
if [[ "$project" == desktop ]]; then
  specs+=(club-operations help-navigation)
  specs+=(auth competitions guardians match-formats integrated-workflows roster)
fi
for spec in "${specs[@]}"; do
  "${compose[@]}" up -d --no-build --wait --wait-timeout 180
  (cd frontend && npx --no-install playwright test "e2e/$spec.spec.ts" --project "$project" \
    --workers 1 --trace off --reporter=list) | tee "$RUNNER_TEMP/club-$spec.log"
  grep -Eq '[1-9][0-9]* passed' "$RUNNER_TEMP/club-$spec.log"
  if grep -Eq '[1-9][0-9]* skipped' "$RUNNER_TEMP/club-$spec.log"; then exit 1; fi
  cleanup
done
