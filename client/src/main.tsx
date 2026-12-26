import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadContent } from './utils/content'
import { getInitialTheme } from './components/ThemeToggle.tsx'

document.documentElement.setAttribute('data-theme', getInitialTheme());

const rootElement = document.getElementById('root') as HTMLElement;
loadContent().finally(() => createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
))
