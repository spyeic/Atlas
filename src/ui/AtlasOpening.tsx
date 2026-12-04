import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Coordinate, Trip } from '../contract'
import { trips as atlasTrips } from '../data'
import globeSrc from '../../content/photos/opening-globe.webp'
import westSrc from '../../content/photos/opening-cloud-west.webp'
import eastSrc from '../../content/photos/opening-cloud-east.webp'

/**
 * The homepage opening: a brisk descent from orbit to the atlas, played inside the map frame while
 * the journal is already readable beside it. The globe dives toward the travel region, then a cloud deck parts over the live map. About 2 s; any input
 * ends it at once, and it never plays with reduced motion.
 */

/** The pre-rendered orthographic globe (README, image provenance). Keep in step with the image. */
const GLOBE = { lon: -100, lat: 36, size: 1280, radius: 600 }
const RAD = Math.PI / 180
/** When the clouds close over the routes, in ms from the first frame; the whole opening takes 2 s. */
const COVER = 1200
/** Longest the clouds wait for the map to finish drawing before they part anyway. */
const HOLD_MS = 1200

type Geometry = {
  frame: { left: number; top: number; width: number; height: number }
  /** Where the map centres the atlas, in frame pixels. */
  x: number
  y: number
  /** The globe box at full (map-matching) scale, its origin on the landing point, and its starting scale. */
  globe: { left: number; top: number; size: number; originX: number; originY: number; from: number }
}

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))

/** Orthographic projection onto the globe image, or null on the far side. */
function project([lon, lat]: Coordinate): [number, number] | null {
  const phi = lat * RAD, lambda = (lon - GLOBE.lon) * RAD, phi0 = GLOBE.lat * RAD
  if (Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lambda) < 0) return null
  const x = Math.cos(phi) * Math.sin(lambda)
  const y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lambda)
  return [GLOBE.size / 2 + GLOBE.radius * x, GLOBE.size / 2 - GLOBE.radius * y]
}

/**
 * The map's index framing, approximated: the same padding as the vector map's fitBounds, so the
 * descent lands where the map centres the routes and at roughly the map's scale.
 */
function landing(width: number, height: number, trips: Trip[]) {
  const points = trips.flatMap((trip) => [...trip.segments.flat(), ...trip.stops.map((stop) => stop.coordinates)])
  const narrow = width < 520
  const [top, right, bottom, left] = narrow ? [48, 60, 32, 24] : [84, 72, 48, 48]
  const w = Math.max(width - left - right, 1), h = Math.max(height - top - bottom, 1)
  if (!points.length) return { lon: -117, lat: 40, x: width / 2, y: height / 2, radius: (512 * 2 ** 4.2) / (2 * Math.PI) / Math.cos(40 * RAD) }
  const lons = points.map(([lon]) => lon), lats = points.map(([, lat]) => lat)
  const west = Math.min(...lons), east = Math.max(...lons), south = Math.min(...lats), north = Math.max(...lats)
  const perRadian = Math.min(w / Math.max((east - west) * RAD, 1e-6), h / Math.max(mercator(north) - mercator(south), 1e-6), (512 * 2 ** 10) / (2 * Math.PI))
  const lat = Math.atan(Math.sinh((mercator(north) + mercator(south)) / 2)) / RAD
  return { lon: (west + east) / 2, lat, x: left + w / 2, y: top + h / 2, radius: perRadian / Math.cos(lat * RAD) }
}

function measure(trips: Trip[]): Geometry | null {
  const rect = document.querySelector('.mapframe__canvas')?.getBoundingClientRect()
  if (!rect || rect.width < 120 || rect.height < 120) return null
  const { width, height } = rect
  const land = landing(width, height, trips)
  // The globe starts whole and centred on the landing point; it ends at the map's scale, within reason.
  const start = .3 * Math.min(width, height)
  const end = Math.min(Math.max(land.radius, start * 2), 4 * Math.max(width, height))
  const k = end / GLOBE.radius
  const [px, py] = project([land.lon, land.lat]) ?? [GLOBE.size / 2, GLOBE.size / 2]
  return {
    frame: { left: rect.left, top: rect.top, width, height },
    x: land.x,
    y: land.y,
    globe: { left: land.x - px * k, top: land.y - py * k, size: GLOBE.size * k, originX: px * k, originY: py * k, from: start / end },
  }
}

/** The vector map has drawn its first full frame, or the bundled overview map is showing. */
function mapIsReady() {
  const frame = document.querySelector<HTMLElement>('.mapframe .journey-map')
  return frame?.dataset.ready === 'true'
}

function canPlay() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('screen and (prefers-reduced-motion: no-preference)').matches
    && document.visibilityState === 'visible'
    && typeof HTMLElement.prototype.animate === 'function'
}

const decoded = (img: HTMLImageElement | null) => {
  if (!img) return Promise.reject(new Error('missing image'))
  if (typeof img.decode === 'function') return img.decode()
  return img.complete && img.naturalWidth ? Promise.resolve() : new Promise<void>((resolve, reject) => {
    img.addEventListener('load', () => resolve(), { once: true })
    img.addEventListener('error', reject, { once: true })
  })
}

export default function AtlasOpening({ index }: { index: boolean }) {
  const [open, setOpen] = useState(() => index && canPlay())
  const [geometry, setGeometry] = useState<Geometry | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const globe = useRef<HTMLDivElement>(null)
  const space = useRef<HTMLDivElement>(null)
  const haze = useRef<HTMLDivElement>(null)
  const cloudDeck = useRef<HTMLDivElement>(null)
  // Leaving the index by any route (link, history, script) ends the opening for this visit.
  if (open && !index) setOpen(false)

  // Measure the map frame before the first paint so the opening sits exactly over it.
  useLayoutEffect(() => {
    if (!open) return
    const next = measure(atlasTrips)
    if (next) setGeometry(next)
    else setOpen(false)
  }, [open])

  useEffect(() => {
    const element = root.current
    if (!open || !geometry || !element) return
    let cancelled = false
    let leaving = false
    const running: Animation[] = []
    const timers: number[] = []
    const close = () => { if (!cancelled) setOpen(false) }

    // Reader input always wins: fade out at once and hand over the map.
    const leave = () => {
      if (leaving || cancelled) return
      leaving = true
      element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished.then(close, close)
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'hashchange', 'popstate'] as const
    for (const event of events) window.addEventListener(event, leave, { capture: true, passive: true })
    // A new layout would misplace the frame; a phone toolbar sliding away does not count.
    const size = [window.innerWidth, window.innerHeight]
    const resize = () => { if (window.innerWidth !== size[0] || Math.abs(window.innerHeight - size[1]) > 120) leave() }
    window.addEventListener('resize', resize, { passive: true })

    const run = () => {
      if (cancelled || leaving) return
      const play = (target: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
        if (target) running.push(target.animate(keyframes, { fill: 'both', ...options }))
      }
      // Descent: zoom at an even perceived speed (geometric scale steps), easing in and landing softly,
      // while the globe turns the last few degrees to north-up like the map.
      const from = geometry.globe.from
      const descent = Array.from({ length: 17 }, (_, i) => {
        const p = i / 16
        return { offset: p, transform: `rotate(${(-9 * (1 - p)).toFixed(3)}deg) scale(${(from * (1 / from) ** p).toFixed(4)})` }
      })
      play(globe.current, descent, { duration: 1500, easing: 'cubic-bezier(.32, 0, .16, 1)' })
      play(globe.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
      // Into the atmosphere: a thin haze rises, space falls away, and the map shows through.
      play(haze.current, [{ opacity: 0 }, { opacity: .4, offset: .4 }, { opacity: 0 }], { delay: 950, duration: 850, easing: 'ease-in-out' })
      play(space.current, [{ opacity: 1 }, { opacity: 0 }], { delay: COVER, duration: 400, easing: 'ease-in-out' })
      // Through the clouds: the deck grows out of the globe as the camera nears it (closer, so faster
      // than the ground), closes over the routes for a moment, then parts and rushes past.
      const clouds = { delay: 500, duration: 1500 }
      const closed = (COVER - clouds.delay) / clouds.duration
      play(cloudDeck.current, [
        { transform: 'scale(.3)' },
        { transform: 'scale(.55)', offset: closed * .55 },
        { transform: 'scale(1)', offset: closed },
        { transform: 'scale(2.2)' },
      ], clouds)
      const part = (direction: 1 | -1): Keyframe[] => [
        { transform: `translateX(${-6 * direction}%)`, opacity: 0 },
        { opacity: .95, offset: closed * .75 },
        { transform: 'translateX(0)', offset: closed, easing: 'cubic-bezier(.3, 0, .6, 1)' },
        { opacity: .9, offset: .7 },
        { transform: `translateX(${35 * direction}%)`, opacity: 0 },
      ]
      play(element.querySelector('.opening-cloud--west'), part(-1), clouds)
      play(element.querySelector('.opening-cloud--east'), part(1), clouds)

      // If the map is still drawing when the clouds close, drift slowly until it is ready.
      timers.push(window.setTimeout(() => {
        if (mapIsReady() || cancelled || leaving) return
        for (const animation of running) animation.updatePlaybackRate(.35)
        const held = performance.now()
        const poll = window.setInterval(() => {
          if (!mapIsReady() && performance.now() - held < HOLD_MS) return
          window.clearInterval(poll)
          for (const animation of running) animation.updatePlaybackRate(1)
        }, 100)
        timers.push(poll)
      }, COVER))
      Promise.all(running.map((animation) => animation.finished)).then(close, () => {})
    }

    // Start only once the artwork can paint; a slow first load skips the opening instead of waiting.
    const images = [...element.querySelectorAll('img')]
    const timeout = new Promise<never>((_, reject) => { timers.push(window.setTimeout(() => reject(new Error('slow')), 900)) })
    Promise.race([Promise.all(images.map(decoded)), timeout]).then(run, leave)

    return () => {
      cancelled = true
      for (const event of events) window.removeEventListener(event, leave, true)
      window.removeEventListener('resize', resize)
      for (const timer of timers) { window.clearTimeout(timer); window.clearInterval(timer) }
      for (const animation of running) animation.cancel()
    }
  }, [open, geometry])

  if (!open || !index || !geometry) return null
  const { frame, globe: g } = geometry
  return (
    <div
      ref={root}
      className="atlas-opening"
      aria-hidden="true"
      style={{ ...frame, '--x': `${geometry.x}px`, '--y': `${geometry.y}px` } as CSSProperties}
    >
      <div ref={space} className="opening-space">
        <div
          ref={globe}
          className="opening-globe"
          style={{ left: g.left, top: g.top, width: g.size, height: g.size, transformOrigin: `${g.originX}px ${g.originY}px` }}
        >
          <img src={globeSrc} alt="" width={GLOBE.size} height={GLOBE.size} />
        </div>
      </div>
      <div ref={haze} className="opening-haze" />
      <div ref={cloudDeck} className="opening-clouds">
        <img className="opening-cloud opening-cloud--west" src={westSrc} alt="" width={768} height={1152} />
        <img className="opening-cloud opening-cloud--east" src={eastSrc} alt="" width={768} height={1152} />
      </div>
    </div>
  )
}
