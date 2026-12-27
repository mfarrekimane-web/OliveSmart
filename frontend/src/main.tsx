import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { CountingPage } from './features/counting/CountingPage'
import { CrownsPage } from './features/crowns/CrownsPage'
import { LoginPage } from './features/auth/LoginPage'
import { initializeAuth, keycloak, logout } from './features/auth/session'
import { VarietiesPage } from './features/varieties/VarietiesPage'
import './styles.css'

function App() {
  const [authenticated, setAuthenticated] = useState<boolean | undefined>(undefined)
  const [page, setPage] = useState<'counting' | 'crowns' | 'varieties'>('counting')

  useEffect(() => {
    let active = true
    initializeAuth()
      .then(() => { if (active) setAuthenticated(Boolean(keycloak.authenticated)) })
      .catch(() => { if (active) setAuthenticated(false) })
    return () => { active = false }
  }, [])

  if (authenticated === undefined) {
    return <main className="shell main auth-loading" aria-live="polite">Vérification de la session…</main>
  }

  if (!authenticated) return <LoginPage />

  async function handleLogout() {
    try { await logout() } catch { window.location.assign('/?section=connexion') }
  }

  return <>
    <header className="topbar">
      <div className="shell topbar-inner">
        <span className="brand"><span className="brand-mark" aria-hidden="true" />OliveSmart</span>
        <nav className="section-nav" aria-label="Fonctionnalités OliveSmart">
          <button type="button" aria-pressed={page === 'counting'} onClick={() => setPage('counting')}>Comptage</button>
          <button type="button" aria-pressed={page === 'crowns'} onClick={() => setPage('crowns')}>Couronnes et carte</button>
          <button type="button" aria-pressed={page === 'varieties'} onClick={() => setPage('varieties')}>Variétés</button>
          <button type="button" className="logout-button" onClick={handleLogout}>Déconnexion</button>
        </nav>
      </div>
    </header>
    <div hidden={page !== 'counting'}><CountingPage /></div>
    {page === 'crowns' && <CrownsPage />}
    {page === 'varieties' && <VarietiesPage />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
