import type { Trip } from '../contract'

/** How the index lists journeys. Plate numbers and the previous and next links stay chronological. */
export type JourneyOrder = 'newest' | 'oldest' | 'longest'
export const journeyOrders: readonly JourneyOrder[] = ['newest', 'oldest', 'longest']

/**
 * Orders journeys for the index. `trips` arrives oldest first, undated journeys last (see loadTrips). Journeys
 * missing what the order needs, a start date or a distance, keep their place after the rest.
 */
export function orderJourneys(trips: Trip[], order: JourneyOrder): Trip[] {
  if (order === 'oldest') return trips
  const known = (trip: Trip) => (order === 'longest' ? trip.distanceKm : trip.startDate) !== undefined
  const newestFirst = trips.filter(known).reverse()
  const ordered = order === 'longest'
    // Stable, so journeys of equal length stay newest first.
    ? newestFirst.sort((a, b) => b.distanceKm! - a.distanceKm!)
    : newestFirst
  return [...ordered, ...trips.filter((trip) => !known(trip))]
}

const key = 'atlas.journeyOrder'
let remembered: JourneyOrder | null = null

/** The reader's last choice in this browser, or newest first. */
export function readJourneyOrder(): JourneyOrder {
  if (remembered) return remembered
  try {
    const saved = localStorage.getItem(key)
    remembered = journeyOrders.find((order) => order === saved) ?? 'newest'
  } catch {
    remembered = 'newest'
  }
  return remembered
}

export function rememberJourneyOrder(order: JourneyOrder) {
  remembered = order
  try { localStorage.setItem(key, order) } catch { /* The choice lasts for this visit. */ }
}
