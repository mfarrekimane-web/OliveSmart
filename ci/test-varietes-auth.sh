#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$repo_root"
node --test varietes/tests/contract.test.mjs
node --test auth/keycloak/realm.test.mjs
npx --yes @redocly/cli@1.25.15 lint "$repo_root/varietes/openapi.yaml"

cd "$repo_root/frontend"
node --test tests/auth.test.mjs
node --test tests/varieties.test.mjs
