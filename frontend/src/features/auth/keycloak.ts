export type KeycloakConfig = {
  url: string
  realm: string
  clientId: string
  redirectUri: string
}

export function buildKeycloakAuthorizationUrl(config: KeycloakConfig): string {
  const base = config.url.replace(/\/+$/, '')
  const realm = encodeURIComponent(config.realm.trim())
  const url = new URL(`${base}/realms/${realm}/protocol/openid-connect/auth`)
  url.search = new URLSearchParams({
    client_id: config.clientId.trim(),
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid',
  }).toString()
  return url.toString()
}

export function getKeycloakConfig(redirectUri: string, env = import.meta.env) {
  return {
    url: env.VITE_KEYCLOAK_URL || 'http://localhost:8082',
    realm: env.VITE_KEYCLOAK_REALM || 'olivesmart',
    clientId: env.VITE_KEYCLOAK_CLIENT_ID || 'olivesmart-frontend',
    redirectUri,
  }
}
