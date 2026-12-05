import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * Whether the private photographs are shown. They start hidden on every visit. The brand's private shortcut on a
 * journey page shows them for this tab, across journeys, until it is pressed again or the page reloads.
 */
let shown = false
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setPrivateShown(value: boolean) {
  if (shown === value) return
  shown = value
  for (const listener of listeners) listener()
}

export const usePrivateShown = () => useSyncExternalStore(subscribe, () => shown, () => false)

/**
 * A password the address carries (`?pwd=…`) shows the section and opens the album by itself, on every journey that
 * has one and again after a reload. Locked by hand (the lock button or the shortcut), the album stays locked for the
 * rest of this page: the address and links keep the password, but it is held back until the shortcut shows the section
 * again. A password the album refused is not tried again on its own. Both are remembered by value, so a different
 * password in the address is tried afresh.
 */
let heldBack: string | null = null
let refused: string | null = null

export const holdBackLinkPassword = (password: string | null) => { heldBack = password }
export const releaseLinkPassword = () => { heldBack = null }
export const isLinkPasswordHeldBack = (password: string) => heldBack === password
export const refuseLinkPassword = (password: string) => { refused = password }
export const isLinkPasswordRefused = (password: string) => refused === password

/**
 * Calls `onPress` when Ctrl or ⌘ is pressed with `letter` (lowercase a–z): ⌘ on macOS, Ctrl on Windows and Linux,
 * and either one anywhere. With Shift or Alt/Option held (AltGr is Ctrl+Alt) it is left alone. The letter is read by
 * character, or by key position when the keyboard layout gives none, and the browser's own use of the chord is
 * cancelled. It works from any focus, the password field and the lightbox included.
 */
export function usePrivateShortcut(letter: string, onPress: () => void, enabled: boolean) {
  const callback = useRef(onPress)
  useEffect(() => { callback.current = onPress })

  useEffect(() => {
    if (!enabled || !letter) return
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.repeat || event.defaultPrevented) return
      const pressed = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase()
        : /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : null
      if (pressed !== letter) return
      event.preventDefault()
      callback.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [letter, enabled])
}
