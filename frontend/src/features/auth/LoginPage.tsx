import { useState } from 'react'
import { buildKeycloakAuthorizationUrl, getKeycloakConfig } from './keycloak'

export function LoginPage({ origin }: { origin?: string } = {}) {
  const [showConfig, setShowConfig] = useState(false)
  const redirectUri = origin ?? (typeof window === 'undefined' ? 'http://localhost:5173' : window.location.origin)
  const config = getKeycloakConfig(redirectUri)
  const authorizationUrl = buildKeycloakAuthorizationUrl(config)

  return <main className="shell main">
    <section className="card login-card" aria-labelledby="login-title">
      <p className="eyebrow">OliveSmart</p>
      <h1 id="login-title">Connexion</h1>
      <p className="intro">Connecte-toi pour accéder aux outils de suivi de ton oliveraie.</p>
      <button type="button" className="primary-button" aria-describedby="login-note" onClick={() => setShowConfig(true)}>
        Se connecter avec Keycloak
      </button>
      <p id="login-note" className="muted">La connexion sera activée lors du prochain branchement.</p>
      <details open={showConfig} className="config-panel">
        <summary>Configuration Keycloak</summary>
        <dl>
          <dt>URL</dt><dd>{config.url}</dd>
          <dt>Realm</dt><dd>{config.realm}</dd>
          <dt>Client</dt><dd>{config.clientId}</dd>
        </dl>
        <label htmlFor="authorization-url">Adresse d’autorisation calculée</label>
        <output id="authorization-url" className="url-output">{authorizationUrl}</output>
      </details>
    </section>
  </main>
}
