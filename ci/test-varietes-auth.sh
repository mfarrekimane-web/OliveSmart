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

cd "$repo_root/api-gateway"
java_version="$(java -version 2>&1 | head -n 1)"
if [[ ! "$java_version" =~ version\ \"21([.\"]|$) ]]; then
  echo "Java 21 requis, définis JAVA_HOME" >&2
  exit 1
fi
export JAVA_HOME="$(dirname "$(dirname "$(command -v java)")")"
./mvnw -B test
