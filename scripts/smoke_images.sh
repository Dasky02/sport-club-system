#!/usr/bin/env bash
set -euo pipefail
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export BACKEND_HOST_PORT=18088 FRONTEND_HOST_PORT=13088 CLUB_SETUP_TOKEN=""
export E2E_BASE_URL=https://localhost:14443 E2E_API_URL=https://localhost:14443/api
export E2E_SECURITY_HTTPS=true E2E_IGNORE_HTTPS_ERRORS=true
compose=(docker compose --env-file .env.example -p "club-smoke-$$" -f docker-compose.yml -f deploy/compose.smoke.yml)
cleanup() { "${compose[@]}" down -v; }
trap cleanup EXIT
"${compose[@]}" up -d --no-build --wait --wait-timeout 180
curl --retry 10 --retry-all-errors --retry-delay 1 -kfsS "$E2E_API_URL/actuator/health" | grep -q UP
(cd frontend && npx --no-install playwright test e2e/frontend-release.spec.ts --project desktop --workers 1 --trace off --reporter=list) | tee "${RUNNER_TEMP:-/tmp}/club-smoke-$$.log"
grep -q '1 passed' "${RUNNER_TEMP:-/tmp}/club-smoke-$$.log"
