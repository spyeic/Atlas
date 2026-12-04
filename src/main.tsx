import { language } from './language'
document.documentElement.lang = language
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

const root = document.getElementById('root')
if (!root) throw new Error('Road Atlas requires a root element.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
