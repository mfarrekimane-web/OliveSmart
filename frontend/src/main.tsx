import { createRoot } from 'react-dom/client'
import { CountingPage } from './features/counting/CountingPage'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <>
    <header className="topbar">
      <div className="shell topbar-inner">
        <span className="brand"><span className="brand-mark" aria-hidden="true" />OliveSmart</span>
        <span className="section-name">Comptage aérien</span>
      </div>
    </header>
    <CountingPage />
  </>,
)
