export type Language = 'zh-CN' | 'en'
const key = 'milemark.language'
function readLanguage(): Language {
  try { return localStorage.getItem(key) === 'en' ? 'en' : 'zh-CN' }
  catch { return 'zh-CN' }
}
export let language = readLanguage()
export function setLanguage(value: Language) {
  language = value
  document.documentElement.lang = value
  window.dispatchEvent(new Event('milemark-language'))
  try { localStorage.setItem(key, value) } catch { /* Preference remains active for this visit. */ }
}
export function t(english: string, chinese: string) {
  return language === 'en' ? english : chinese
}
