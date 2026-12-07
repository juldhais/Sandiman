import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
// Fonts are bundled rather than loaded from a CDN: a password manager should
// make no third-party requests, and the offline app shell must render the
// same typeface. Only the upright variable fonts are imported (no italics).
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root element #root was not found in index.html')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
    .catch((cause: unknown) => {
      console.warn('Sandiman could not register its offline app shell.', cause)
    })
}
