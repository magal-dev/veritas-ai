import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/hanken-grotesk/latin-400.css'
import '@fontsource/hanken-grotesk/latin-500.css'
import '@fontsource/hanken-grotesk/latin-600.css'
import './index.css'
import App from './App.tsx'

// O reflexo dos botões de vidro acompanha o ponteiro.
window.addEventListener('pointermove', (event) => {
  const glass = (event.target as Element).closest?.<HTMLElement>('.glass')
  if (!glass) return
  const box = glass.getBoundingClientRect()
  glass.style.setProperty('--mx', `${event.clientX - box.left}px`)
  glass.style.setProperty('--my', `${event.clientY - box.top}px`)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
