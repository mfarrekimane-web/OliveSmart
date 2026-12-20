import { useEffect, useState } from 'react'
import { getKeycloakConfig } from './keycloak'
import { initializeAuth, keycloak, login, logout } from './session'

export function LoginPage({ origin }: { origin?: string } = {}) {
  const [showConfig, setShowConfig] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const redirectUri = origin ?? (typeof window === 'undefined' ? 'http://localhost:5173' : window.location.origin)
  const config = getKeycloakConfig(redirectUri)

  useEffect(() => { initializeAuth().then(() => setReady(true)).catch(() => setError('Impossible de joindre Keycloak.')) }, [])
  async function handleLogin() {
    try { await login() } catch { setError('La connexion Keycloak a échoué.') }
  }
  async function handleLogout() {
    try { await logout() } catch { setError('La déconnexion a échoué.') }
  }

  return <main className="shell main">
    <section className="card login-card" aria-labelledby="login-title">
      <p className="eyebrow">OliveSmart</p>
      <h1 id="login-title">Connexion</h1>
      <p className="intro">Connecte-toi pour accéder aux outils de suivi de ton oliveraie.</p>
      {keycloak.authenticated
        ? <button type="button" className="primary-button" onClick={handleLogout}>Se déconnecter</button>
        : <button type="button" className="primary-button" disabled={!ready} onClick={handleLogin}>Se connecter avec Keycloak</button>}
      {keycloak.authenticated && <p role="status">Connexion active</p>}
      {error && <p role="alert">{error}</p>}
      <p id="login-note" className="muted">Le jeton d’accès est conservé en mémoire et renouvelé avant expiration.</p>
      <details open={showConfig} className="config-panel">
        <summary>Configuration Keycloak</summary>
        <dl>
          <dt>URL</dt><dd>{config.url}</dd>
          <dt>Realm</dt><dd>{config.realm}</dd>
          <dt>Client</dt><dd>{config.clientId}</dd>
        </dl>
        <p>Flux Authorization Code avec PKCE S256.</p>
      </details>
    </section>
  </main>
}
