import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { PopupDePerguntas } from './telas/Popup'
import './estilo.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <PopupDePerguntas />
  </StrictMode>,
)

// Em produção, registra o service worker para o app poder ser instalado e abrir rápido.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
