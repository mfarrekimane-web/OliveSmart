export type KeycloakConfig = {
  url: string
  realm: string
  clientId: string
  redirectUri: string
}

export function getKeycloakConfig(redirectUri: string, env = import.meta.env): KeycloakConfig {
  return {
    url: env.VITE_KEYCLOAK_URL || 'http://localhost:8180',
    realm: env.VITE_KEYCLOAK_REALM || 'olivesmart',
    clientId: env.VITE_KEYCLOAK_CLIENT_ID || 'olivesmart-frontend',
    redirectUri,
  }
}
