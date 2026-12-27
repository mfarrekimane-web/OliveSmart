import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
test.after(async () => { await vite.close() })
test('la configuration Keycloak par défaut et celle du frontend utilisent le port 8180', async () => {
  const { getKeycloakConfig } = await vite.ssrLoadModule('/src/features/auth/keycloak.ts')
  assert.equal(getKeycloakConfig('http://localhost:5173').url, 'http://localhost:8180')
  const configured = getKeycloakConfig('http://localhost:5173', { VITE_KEYCLOAK_URL: 'http://localhost:8180/', VITE_KEYCLOAK_REALM: 'olivesmart', VITE_KEYCLOAK_CLIENT_ID: 'olivesmart-frontend' })
  assert.equal(configured.url, 'http://localhost:8180/')
  assert.equal(configured.realm, 'olivesmart')
  assert.equal(configured.clientId, 'olivesmart-frontend')
})

test('ajoute le jeton Bearer à la requête', async () => {
  const { createAuthenticatedFetch } = await vite.ssrLoadModule('/src/features/auth/session.ts')
  let captured
  const call = createAuthenticatedFetch(async () => 'jeton-test', async (url, init) => {
    captured = { url, init }
    return new Response(null, { status: 204 })
  })
  await call('/api/varieties', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
  assert.equal(captured.url, '/api/varieties')
  assert.equal(new Headers(captured.init.headers).get('Authorization'), 'Bearer jeton-test')
  assert.equal(new Headers(captured.init.headers).get('Content-Type'), 'application/json')
})

test('retire Content-Type pour FormData et conserve le jeton Bearer', async () => {
  const { createAuthenticatedFetch } = await vite.ssrLoadModule('/src/features/auth/session.ts')
  let captured
  const call = createAuthenticatedFetch(async () => 'jeton-test', async (url, init) => {
    captured = { url, init }
    return new Response(null, { status: 204 })
  })
  await call('/api/varieties/predict', {
    method: 'POST',
    body: new FormData(),
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  const headers = new Headers(captured.init.headers)
  assert.equal(headers.get('Authorization'), 'Bearer jeton-test')
  assert.equal(headers.get('Content-Type'), null)
})

test('n’envoie aucune requête si la session Keycloak simulée ne fournit pas de jeton', async () => {
  const { createAuthenticatedFetch } = await vite.ssrLoadModule('/src/features/auth/session.ts')
  let called = false
  const call = createAuthenticatedFetch(async () => undefined, async () => { called = true; return new Response() })
  await assert.rejects(call('/api/varieties'), /Connexion requise/)
  assert.equal(called, false)
})

test('présente une page de connexion dédiée avant les fonctions OliveSmart', async () => {
  const { LoginPage } = await vite.ssrLoadModule('/src/features/auth/LoginPage.tsx')
  const html = renderToStaticMarkup(createElement(LoginPage))
  assert.match(html, /Une vision claire de chaque olivier/)
  assert.match(html, /Préparation de la connexion/)
  assert.match(html, /Comptage des arbres/)
  assert.doesNotMatch(html, /type="password"/)
})
