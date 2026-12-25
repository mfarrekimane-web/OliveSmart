import { useEffect, useState } from 'react'
import { initializeAuth, login } from './session'

export function LoginPage() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { initializeAuth().then(() => setReady(true)).catch(() => setError('Impossible de joindre Keycloak.')) }, [])
  async function handleLogin() {
    try { await login() } catch { setError('La connexion Keycloak a échoué.') }
  }

  return <main className="shell main">
    <div className="auth-layout">
      <section className="auth-intro" aria-labelledby="auth-welcome-title">
        <span className="auth-brand"><span className="brand-mark" aria-hidden="true" /> OliveSmart</span>
        <p className="auth-kicker">La donnée au service de l’oliveraie</p>
        <h1 id="auth-welcome-title">Une vision claire de chaque olivier.</h1>
        <p className="auth-description">Centralisez le comptage, la segmentation des couronnes et l’identification des variétés dans un espace unique.</p>
        <ul className="auth-highlights" aria-label="Fonctionnalités disponibles après connexion">
          <li><span aria-hidden="true">01</span> Comptage des arbres</li>
          <li><span aria-hidden="true">02</span> Cartographie des couronnes</li>
          <li><span aria-hidden="true">03</span> Identification variétale</li>
        </ul>
      </section>
      <section className="card auth-card" aria-labelledby="login-title">
        <div className="auth-card-icon" aria-hidden="true">O</div>
        <p className="auth-card-kicker">Espace sécurisé</p>
        <h2 id="login-title">Connexion</h2>
        <p className="auth-card-copy">Connectez-vous avec votre compte OliveSmart pour continuer.</p>
        <button type="button" className="auth-submit" disabled={!ready} onClick={handleLogin}>
          <span>{ready ? 'Continuer avec Keycloak' : 'Préparation de la connexion…'}</span>
          <span aria-hidden="true">→</span>
        </button>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <p className="auth-footnote">Authentification centralisée · Vos fonctions s’ouvrent après connexion.</p>
      </section>
    </div>
  </main>
}
