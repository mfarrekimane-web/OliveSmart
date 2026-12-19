#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../frontend"
node --test tests/counting.test.mjs

if [[ -n "${OLIVESMART_COUNTING_GRPC_ADDRESS:-}" ]]; then
  node --test tests/counting-grpc.test.mjs
else
  echo "Test avec le modèle ignoré : aucune adresse gRPC n’a été renseignée."
fi
