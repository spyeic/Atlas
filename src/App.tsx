import { chineseTrip } from './localized-trips'
import { language, setLanguage, type Language, t } from './language'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import JourneyMap from './JourneyMap'
import { brand } from './brand'
import { issues, trips as originals } from './data'
import Colophon from './ui/Colophon'
import AtlasOpening from './ui/AtlasOpening'
import Masthead from './ui/Masthead'
import TripDetail from './ui/TripDetail'
import TripIndex from './ui/TripIndex'
import { useAtlasRoute } from './ui/useAtlasRoute'
import './styles.css'

const chineseTrips = originals.map(chineseTrip)
const hasDemo = originals.some((t) => t.demo)

export default function App() {
  const [locale, setLocale] = useState(language)
  const trips = locale === 'en' ? originals : chineseTrips
  const changeLanguage = (value: Language) => {
    if (value === language) return
    const apply = () => {
      setLanguage(value)
      setLocale(value)
    }
    // A short cross-fade rather than every word swapping in one frame. The map frame keeps drawing live.
    if ('startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(apply)).ready.catch(() => { /* Skipped by a newer transition. */ })
    } else {
      apply()
    }
  }
  const { location, navigate, indexScroll } = useAtlasRoute(trips)
  const { route, missing, origin, previousTripId, password } = location
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [hoverStopId, setHoverStopId] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const tripIndex = route.tripId ? trips.findIndex((t) => t.id === route.tripId) : -1
  const trip = tripIndex >= 0 ? trips[tripIndex] : null
  const day = trip && route.day !== null ? trip.days[route.day] : null
  const stop = trip && route.stopId ? trip.stops.find((s) => s.id === route.stopId) ?? null : null

  // Document title mirrors the deepest selection.
  useEffect(() => {
    const parts = [stop?.name, day && !stop ? t(`Day ${route.day! + 1}`, `第 ${route.day! + 1} 天`) : null, trip?.title, brand.name].filter(Boolean)
    document.title = parts.join(' · ')
  }, [trip, day, stop, route.day])

  // Hover belongs to whatever is under the pointer now; a navigation resets it.
  useEffect(() => { setHoverId(null); setHoverStopId(null) }, [route.tripId])

  // Focus and scroll continuity between the index and a trip. Runs only when
  // the open trip changes; day and stop changes keep focus where it is.
  const first = useRef(true)
  const cameFrom = useRef(previousTripId)
  cameFrom.current = previousTripId
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (route.tripId) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.getElementById('trip-heading')?.focus({ preventScroll: true })
    } else {
      window.scrollTo({ top: indexScroll.current, behavior: 'instant' })
      const from = cameFrom.current
      const back = from ? document.querySelector<HTMLElement>(`[data-trip-link="${CSS.escape(from)}"]`) : null
      ;(back ?? document.getElementById('index-heading'))?.focus({ preventScroll: true })
    }
  }, [route.tripId, indexScroll])

  // Announce day and stop changes; trip changes move focus to the heading instead.
  const lastTrip = useRef(route.tripId)
  useEffect(() => {
    if (lastTrip.current !== route.tripId) {
      lastTrip.current = route.tripId
      return
    }
    if (!trip) return
    if (stop) setAnnouncement(`${stop.name}${route.day !== null ? t(`, day ${route.day + 1}`, `，第 ${route.day + 1} 天`) : ''}`)
    else if (day) setAnnouncement(t(`Day ${route.day! + 1}: ${day.title}`, `第 ${route.day! + 1} 天 · ${day.title}`))
    else setAnnouncement(t(`Whole route of ${trip.title}`, `${trip.title}全程`))
  }, [trip, day, stop, route.day, route.tripId])

  // Escape steps out one level: stop → day → whole trip.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !route.tripId) return
      if (document.querySelector('dialog[open], .leaflet-popup, .maplibregl-popup')) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (route.stopId) navigate({ ...route, stopId: null })
      else if (route.day !== null) navigate({ ...route, day: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route, navigate])

  const onTrip = useCallback((id: string) => {
    navigate({ tripId: id, day: null, stopId: null }, 'map')
  }, [navigate])

  const onStop = useCallback((id: string) => {
    if (!trip) return
    const keepDay = route.day !== null && trip.days[route.day]?.stopIds.includes(id)
    const owner = trip.days.findIndex((d) => d.stopIds.includes(id))
    navigate({ tripId: trip.id, day: keepDay ? route.day : owner >= 0 ? owner : null, stopId: id }, 'map')
  }, [trip, route.day, navigate])

  const hovered = hoverId && hoverId !== route.tripId ? trips.find((t) => t.id === hoverId) : null
  // The map's 'you are here' chip: the open trip, then the day and stop, or the number of journeys.
  const caption = trip
    ? [trip.title, day ? t(`Day ${route.day! + 1}`, `第 ${route.day! + 1} 天`) : null, stop?.name].filter(Boolean).join(' › ')
    : t(`${trips.length} journeys`, `${trips.length} 段旅程`)

  return (
    <div className="atlas" data-view={trip ? 'trip' : 'index'} style={{ '--accent': brand.accent } as CSSProperties}>
      <button type="button" className="skip-link" onClick={() => {
        const target = document.getElementById(trip ? 'trip-heading' : 'index-list-heading')
        target?.setAttribute('tabindex', '-1')
        target?.focus()
      }}>
        {t(trip ? 'Skip to journey' : 'Skip to index', trip ? '跳至旅行详情' : '跳至旅行目录')}
      </button>

      <Masthead changeLanguage={changeLanguage} trips={trips} compact={!!trip} />

      <main className="sheet" id="content">
        {trip ? (
          <TripDetail
            key={trip.id}
            trip={trip}
            route={route}
            plate={tripIndex + 1}
            plates={trips.length}
            previous={trips[tripIndex - 1] ?? null}
            next={trips[tripIndex + 1] ?? null}
            follow={origin === 'map' || origin === 'load' ? origin : null}
            hoverStopId={hoverStopId}
            onHoverStop={setHoverStopId}
            password={password}
          />
        ) : (
          <TripIndex trips={trips} hoverId={hoverId} missing={missing} onHover={setHoverId} />
        )}
      </main>

      <section className="mapframe" aria-label={t('Map', '地图')}>
        <p className="mapframe__caption" aria-hidden="true">
          <span>{caption}</span>
          {hovered && <span className="mapframe__hover" style={{ '--trip': hovered.color } as CSSProperties}>{hovered.title}</span>}
        </p>
        <div className="mapframe__canvas">
          <JourneyMap
            trips={trips}
            tripId={route.tripId}
            hoverId={hoverId}
            dayIndex={route.day}
            stopId={route.stopId}
            onTrip={onTrip}
            onHover={setHoverId}
            onStop={onStop}
            hoverStopId={hoverStopId}
            onHoverStop={setHoverStopId}
          />
        </div>
      </section>

      <AtlasOpening index={!trip && !missing} />

      <Colophon issues={issues} hasDemo={hasDemo} />

      <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
    </div>
  )
}
