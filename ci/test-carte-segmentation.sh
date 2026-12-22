#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../frontend"
node --test tests/crowns.test.mjs tests/inventory-integration.test.mjs
