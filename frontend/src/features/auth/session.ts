import Keycloak from 'keycloak-js'
import { getKeycloakConfig } from './keycloak'

const config = getKeycloakConfig(typeof window === 'undefined' ? 'http://localhost:5173' : window.location.origin)
export const keycloak = new Keycloak({ url: config.url, realm: config.realm, clientId: config.clientId })
let initialization: Promise<boolean> | undefined

export function initializeAuth(): Promise<boolean> {
  initialization ??= keycloak.init({ onLoad: 'check-sso', pkceMethod: 'S256', checkLoginIframe: false })
  return initialization
}

export function login(): Promise<void> {
  return keycloak.login({ redirectUri: config.redirectUri })
}

export function logout(): Promise<void> {
  return keycloak.logout({ redirectUri: config.redirectUri })
}

export async function getAccessToken(): Promise<string | undefined> {
  await initializeAuth()
  if (!keycloak.authenticated) return undefined
  try {
    await keycloak.updateToken(30)
    return keycloak.token
  } catch {
    return undefined
  }
}

export async function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  return createAuthenticatedFetch(getAccessToken)(input, init)
}

export function createAuthenticatedFetch(tokenProvider: () => Promise<string | undefined>, request: typeof fetch = fetch) {
  return async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
  const token = await tokenProvider()
  if (!token) throw new Error('Connexion requise pour appeler ce service.')
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init.body instanceof FormData) headers.delete('Content-Type')
  return request(input, { ...init, headers })
  }
}
