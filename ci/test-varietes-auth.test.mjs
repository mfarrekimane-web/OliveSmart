import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const scriptUrl = new URL('./test-varietes-auth.sh', import.meta.url)

test('le script de tests variétés et authentification existe et démarre en mode strict', async () => {
  const script = (await readFile(scriptUrl, 'utf8')).replace(/\r\n/g, '\n')
  assert.match(script, /^#!\/usr\/bin\/env bash\nset -euo pipefail(?:\r?\n)/)
})

test('le script appelle les tests variétés, Keycloak, frontend, Redocly et gateway', async () => {
  const script = (await readFile(scriptUrl, 'utf8')).replace(/\r\n/g, '\n')
  for (const command of [
    'node --test varietes/tests/contract.test.mjs',
    'node --test auth/keycloak/realm.test.mjs',
    'node --test tests/auth.test.mjs',
    'node --test tests/varieties.test.mjs',
    'npx --yes @redocly/cli@1.25.15 lint',
    '"$repo_root/varietes/openapi.yaml"',
    'java -version',
    'Java 21 requis, définis JAVA_HOME',
    'cd "$repo_root/api-gateway"',
    './mvnw -B test',
  ]) assert.ok(script.includes(command), `commande absente : ${command}`)
  assert.match(script, /java_version=.*java -version/)
  assert.match(script, /version\\\s\\"21/)
})
