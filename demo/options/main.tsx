import { language } from '../../src/language'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './options.css'

document.documentElement.lang = language
const root = document.getElementById('root')
if (!root) throw new Error('The map options preview requires a root element.')
createRoot(root).render(<StrictMode><App /></StrictMode>)
