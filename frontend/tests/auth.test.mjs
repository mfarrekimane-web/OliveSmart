import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
test('construit une adresse Keycloak avec les paramètres OIDC et la configuration Vite', async () => {
  try {
    const { buildKeycloakAuthorizationUrl, getKeycloakConfig } = await vite.ssrLoadModule('/src/features/auth/keycloak.ts')
    const config = getKeycloakConfig('http://localhost:5173', {
      VITE_KEYCLOAK_URL: 'http://localhost:8082/', VITE_KEYCLOAK_REALM: 'olivesmart', VITE_KEYCLOAK_CLIENT_ID: 'olivesmart-frontend',
    })
    const url = new URL(buildKeycloakAuthorizationUrl(config))
    assert.equal(url.origin, 'http://localhost:8082')
    assert.equal(url.pathname, '/realms/olivesmart/protocol/openid-connect/auth')
    assert.equal(url.searchParams.get('client_id'), 'olivesmart-frontend')
    assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:5173')
    assert.equal(url.searchParams.get('response_type'), 'code')
    assert.equal(url.searchParams.get('scope'), 'openid')
  } finally { await vite.close() }
})

test('l’écran de connexion présente le bouton et l’adresse calculée', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const { LoginPage } = await server.ssrLoadModule('/src/features/auth/LoginPage.tsx')
    const html = renderToStaticMarkup(createElement(LoginPage, { origin: 'http://localhost:5173' }))
    assert.match(html, /Se connecter avec Keycloak/)
    assert.match(html, /http:\/\/localhost:8082\/realms\/olivesmart\/protocol\/openid-connect\/auth/)
  } finally { await server.close() }
})
