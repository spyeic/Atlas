export type Language = 'zh-CN' | 'en'
const key = 'atlas.language'
// Read once from the project's former name so a saved choice survives the rename; index.html does the same.
const legacyKey = 'milemark.language'
function readLanguage(): Language {
  try { return (localStorage.getItem(key) ?? localStorage.getItem(legacyKey)) === 'en' ? 'en' : 'zh-CN' }
  catch { return 'zh-CN' }
}
export let language = readLanguage()
export function setLanguage(value: Language) {
  language = value
  document.documentElement.lang = value
  window.dispatchEvent(new Event('atlas-language'))
  try {
    localStorage.setItem(key, value)
    localStorage.removeItem(legacyKey)
  } catch { /* Preference remains active for this visit. */ }
}
export function t(english: string, chinese: string) {
  return language === 'en' ? english : chinese
}
