import type { Trip } from '../contract'

/** Application location. `day` is zero-based here and one-based in the URL. */
export type Route = { tripId: string | null; day: number | null; stopId: string | null }

export const HOME: Route = { tripId: null, day: null, stopId: null }

/**
 * Path grammar:
 *   /                                   index
 *   /trip/{id}                          whole trip
 *   /trip/{id}/day/{n}                  one day (1-based)
 *   /trip/{id}/stop/{stopId}            one stop (day inferred)
 *   /trip/{id}/day/{n}/stop/{stopId}    one stop on a given day
 */
export function parsePath(path: string): Route {
  const parts = path.split('/').filter(Boolean).map(safeDecode)
  const route: Route = { ...HOME }
  if (parts[0] !== 'trip' || !parts[1]) return route
  route.tripId = parts[1]
  for (let i = 2; i < parts.length; i += 2) {
    const key = parts[i]
    const value = parts[i + 1]
    if (value === undefined) break
    if (key === 'day' && /^\d+$/.test(value)) route.day = Number(value) - 1
    else if (key === 'stop') route.stopId = value
  }
  return route
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

export function formatPath(route: Route): string {
  if (!route.tripId) return '/'
  let path = `/trip/${encodeURIComponent(route.tripId)}`
  if (route.day !== null) path += `/day/${route.day + 1}`
  if (route.stopId) path += `/stop/${encodeURIComponent(route.stopId)}`
  return path
}

/** The query parameter that carries the shared private-album password in atlas links. */
export const passwordParam = 'pwd'

/** The private-album password in a query string (the address bar's by default), or null when it carries none. */
export function linkPassword(search: string = window.location.search): string | null {
  return new URLSearchParams(search).get(passwordParam)
}

/** `?pwd=…` for a password, or nothing without one. */
export function passwordQuery(password: string | null): string {
  return password === null ? '' : `?${new URLSearchParams([[passwordParam, password]])}`
}

/** A route's path under the atlas base, with no query or fragment. */
export function routePath(tripId: string | null, day: number | null = null, stopId: string | null = null): string {
  return new URL(formatPath({ tripId, day, stopId }).slice(1), document.baseURI).pathname
}

/**
 * A link to a route. The password the address bar carries, if any, rides along, read when the link is drawn, so a
 * link followed in place, opened in a new tab or reloaded keeps the private album open. Nothing else in the query or
 * fragment is carried.
 */
export function href(tripId: string | null, day: number | null = null, stopId: string | null = null): string {
  return routePath(tripId, day, stopId) + passwordQuery(linkPassword())
}

export type Resolved = { route: Route; trip: Trip | null; missing: string | null }

/**
 * Validate a parsed route against the data and keep day and stop in sync:
 * a stop always lives inside the selected day, and a stop without a day
 * selects the first day that visits it.
 */
export function resolve(route: Route, trips: Trip[]): Resolved {
  if (!route.tripId) return { route: HOME, trip: null, missing: null }
  const trip = trips.find((t) => t.id === route.tripId) ?? null
  if (!trip) return { route: HOME, trip: null, missing: route.tripId }

  let day: number | null = route.day !== null && route.day >= 0 && route.day < trip.days.length ? route.day : null
  const stopId = route.stopId && trip.stops.some((s) => s.id === route.stopId) ? route.stopId : null

  if (stopId && !(day !== null && trip.days[day].stopIds.includes(stopId))) {
    const owner = trip.days.findIndex((d) => d.stopIds.includes(stopId!))
    // A stop that no day visits is still selectable on the whole-trip view.
    day = owner >= 0 ? owner : null
  }

  return { route: { tripId: trip.id, day, stopId }, trip, missing: null }
}

export function sameRoute(a: Route, b: Route): boolean {
  return a.tripId === b.tripId && a.day === b.day && a.stopId === b.stopId
}
