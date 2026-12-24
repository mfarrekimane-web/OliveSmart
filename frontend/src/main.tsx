import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { CountingPage } from './features/counting/CountingPage'
import { CrownsPage } from './features/crowns/CrownsPage'
import { LoginPage } from './features/auth/LoginPage'
import { VarietiesPage } from './features/varieties/VarietiesPage'
import './styles.css'

function App() {
  const [page, setPage] = useState<'counting' | 'crowns' | 'auth' | 'varieties'>(() =>
    new URLSearchParams(window.location.search).get('section') === 'connexion' ? 'auth' : 'counting',
  )

  return <>
    <header className="topbar">
      <div className="shell topbar-inner">
        <span className="brand"><span className="brand-mark" aria-hidden="true" />OliveSmart</span>
        <nav className="section-nav" aria-label="Fonctionnalités OliveSmart">
          <button type="button" aria-pressed={page === 'counting'} onClick={() => setPage('counting')}>Comptage</button>
          <button type="button" aria-pressed={page === 'crowns'} onClick={() => setPage('crowns')}>Couronnes et carte</button>
          <button type="button" aria-pressed={page === 'auth'} onClick={() => setPage('auth')}>Connexion</button>
          <button type="button" aria-pressed={page === 'varieties'} onClick={() => setPage('varieties')}>Variétés</button>
        </nav>
      </div>
    </header>
    <div hidden={page !== 'counting'}><CountingPage /></div>
    {page === 'crowns' && <CrownsPage />}
    {page === 'auth' && <LoginPage />}
    {page === 'varieties' && <VarietiesPage />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
