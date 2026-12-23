import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/geist-sans'
import './index.css'
import i18n from './i18n'
import { isSiteLanguage, siteLanguage } from './content/site-language'
import App from './App.tsx'
import { installPublicRouting, legacyPublicPath } from './lib/public-routing'

function initialLanguage() {
  const url = new URL(window.location.href)
  const legacy = legacyPublicPath(url.hash)
  const query = legacy ? new URL(legacy, url).searchParams : url.searchParams
  const explicit = query.get('lang') ?? url.searchParams.get('lang')
  if (isSiteLanguage(explicit)) return explicit
  try {
    const saved = localStorage.getItem('fimel_user_lang')
    if (isSiteLanguage(saved)) return saved
  } catch { /* Browser preferences still work when storage is disabled. */ }
  return siteLanguage(navigator.languages?.[0] || navigator.language || 'en')
}

void i18n.changeLanguage(initialLanguage())
installPublicRouting(import.meta.env.BASE_URL)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
