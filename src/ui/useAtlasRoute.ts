import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Trip } from '../contract'
import { linkPassword, parsePath, passwordParam, passwordQuery, resolve, routePath, sameRoute, type Route } from './route'

/** `load` covers fresh loads, typed or pasted URLs and Back/Forward. */
export type Origin = 'load' | 'link' | 'map'

export type AtlasLocation = {
  route: Route
  /** Trip ID from the URL that does not exist, shown as a notice on the index. */
  missing: string | null
  /** What caused the latest change; the map's own clicks make the text follow. */
  origin: Origin
  /** Trip that was open before the latest change (for focus continuity). */
  previousTripId: string | null
  /** The shared private-album password the address carries (`?pwd=…`), kept through every atlas navigation. */
  password: string | null
}

function read(trips: Trip[], origin: Origin, previousTripId: string | null): AtlasLocation {
  const url = new URL(window.location.href)
  const base = new URL(document.baseURI).pathname
  const legacy = url.hash.startsWith('#/')
  const { route, missing } = resolve(parsePath(legacy ? url.hash.slice(1) : url.pathname.slice(base.length)), trips)
  const canonical = routePath(route.tripId, route.day, route.stopId)
  if (legacy || url.pathname !== canonical) {
    window.history.replaceState(window.history.state, '', canonical + url.search + (legacy ? '' : url.hash))
  }
  return { route, missing, origin, previousTripId, password: url.searchParams.get(passwordParam) }
}

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

const ignore = () => {}

/** Keep ordinary shareable links, map selection and browser history in sync. */
export function useAtlasRoute(trips: Trip[]) {
  const [location, setLocation] = useState<AtlasLocation>(() => read(trips, 'load', null))
  /** Latest location the URL asked for; may be ahead of `location` mid-transition. */
  const target = useRef(location)
  const transition = useRef<ViewTransition | null>(null)
  /** Index scroll position, restored when coming back from a trip. */
  const indexScroll = useRef(0)

  const sync = useCallback((origin: Origin) => {
    const before = target.current
    const next = read(trips, origin, before.route.tripId)
    if (sameRoute(before.route, next.route) && before.missing === next.missing && before.password === next.password) return

    const tripChanged = before.route.tripId !== next.route.tripId
    if (tripChanged && before.route.tripId === null) indexScroll.current = window.scrollY
    target.current = next
    // Always commit the newest target, whichever callback runs last.
    const commit = () => setLocation(target.current)

    if (transition.current) {
      // A transition is already pending: drop its animation and commit directly.
      transition.current.skipTransition()
      commit()
      return
    }
    if (tripChanged && 'startViewTransition' in document && !reducedMotion()) {
      const running = document.startViewTransition(() => flushSync(commit))
      transition.current = running
      // `ready` rejects when a transition is skipped; that is expected here.
      running.ready.catch(ignore)
      running.updateCallbackDone.catch(ignore)
      running.finished.catch(ignore).finally(() => {
        if (transition.current === running) transition.current = null
      })
    } else {
      commit()
    }
  }, [trips])

  /** Opens a route's path in place. Other query parameters and the fragment are left behind; the password is not. */
  const visit = useCallback((path: string, origin: Origin, password: string | null = linkPassword()) => {
    if (path === window.location.pathname && password === linkPassword() && !window.location.hash) return
    window.history.pushState(null, '', path + passwordQuery(password))
    sync(origin)
  }, [sync])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.target || link.hasAttribute('download')) return
      const url = new URL(link.href)
      const home = routePath(null)
      // Atlas links carry nothing but the password; a link with any other query or a fragment loads as a page.
      const query = new URLSearchParams(url.search)
      const password = query.get(passwordParam)
      query.delete(passwordParam)
      if (url.origin !== window.location.origin || query.size || url.hash) return
      if (url.pathname !== home && !url.pathname.startsWith(home + 'trip/')) return
      event.preventDefault()
      visit(url.pathname, 'link', password ?? linkPassword())
    }
    const restore = () => sync('load')
    document.addEventListener('click', onClick)
    window.addEventListener('popstate', restore)
    window.addEventListener('hashchange', restore)
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('popstate', restore)
      window.removeEventListener('hashchange', restore)
    }
  }, [sync, visit])

  const navigate = useCallback((route: Route, origin: Origin = 'link') => {
    visit(routePath(route.tripId, route.day, route.stopId), origin)
  }, [visit])

  return { location, navigate, indexScroll }
}
