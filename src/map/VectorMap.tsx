import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre derives its worker URL at runtime, which bundlers cannot see, so emit the worker as an asset.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Coordinate, MapProps, Trip } from '../contract'
import { brand } from '../brand'
import { t } from '../language'
import { CLARITY, CLARITY_PLACE_LAYERS, clarityLayers, claritySources } from './clarity-basemap'
import { allCoordinates } from './geometry'
import { ATTRIBUTION, all, declutter, dotImage, FONT, nameExpr, reducedMotion, roundedImage, VECTOR, z } from './vector-kit'
import './vector-map.css'

maplibregl.setWorkerUrl(workerUrl)

export type FailReason = 'webgl' | 'network'
type Props = MapProps & { onReady: () => void; onFail: (reason: FailReason) => void }

/** Geographic names keep their English or local spelling in both interface languages. */
const NAME = nameExpr('en')
const MOON = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10.5 1.6A6.5 6.5 0 1 0 14.4 10 5.3 5.3 0 0 1 10.5 1.6z" fill="currentColor"/></svg>'
/** Keep each line continuous across the antimeridian; MapLibre draws longitudes beyond ±180. */
function unwrap(line: Coordinate[]): Coordinate[] {
  let previous = line[0]?.[0] ?? 0
  return line.map(([lon, lat]) => {
    const near = lon + 360 * Math.round((previous - lon) / 360)
    previous = near
    return [near, lat]
  })
}

function anchorOf(trip: Trip): Coordinate | undefined {
  const longest = trip.segments.reduce((a, b) => (b.length > a.length ? b : a), trip.segments[0] ?? [])
  return longest[Math.floor(longest.length * .5)] ?? trip.stops[0]?.coordinates
}

function style(): StyleSpecification {
  const { ground, labels } = clarityLayers({ name: NAME, minorName: NAME, placeFilter: ['literal', true] as unknown as FilterSpecification })
  const emphasis = (normal: number, dim: number, background: number): ExpressionSpecification =>
    ['match', ['coalesce', ['feature-state', 'emphasis'], 'normal'], 'dim', dim, 'background', background, normal]
  const routeLayers: LayerSpecification[] = [
    ...(['routes', 'day'] as const).flatMap((source) => {
      const day = source === 'day'
      return [
        { name: 'halo', color: '#ffffff', width: z(5, 6, 10, 9, 15, 15), opacity: day ? .92 : emphasis(.92, .45, 0) },
        { name: 'casing', color: CLARITY.routeCasing, width: z(5, 4, 10, 6, 15, 11), opacity: day ? 1 : emphasis(1, .25, 0) },
        { name: 'line', color: CLARITY.route, width: z(5, 2.75, 10, 4.5, 15, 8), opacity: day ? 1 : emphasis(1, .38, .10) },
      ].map(({name, color, width, opacity}): LayerSpecification => ({
        id: source + '-' + name, type: 'line', source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': color, 'line-width': width, 'line-opacity': opacity },
      }))
    }),
    { id: 'route-hit', type: 'line', source: 'routes', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 } },
  ]
  // Invisible copies of the DOM pills, placed first, so basemap labels move aside instead of hiding beneath them.
  const blocker: LayerSpecification = { id: 'pin-blocker', type: 'symbol', source: 'pins', layout: { 'text-field': ['get', 'label'], 'text-font': FONT.bold, 'text-size': 13, 'text-anchor': 'bottom', 'text-offset': [0, -.5], 'text-padding': 10, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } }
  const empty = { type: 'FeatureCollection' as const, features: [] }
  return {
    version: 8, glyphs: VECTOR.glyphs, sprite: VECTOR.sprite,
    sources: {
      omt: VECTOR.source, ...claritySources(),
      routes: { type: 'geojson', data: empty, promoteId: 'key', tolerance: .1, maxzoom: 18, attribution: ATTRIBUTION.route },
      day: { type: 'geojson', data: empty, tolerance: .1, maxzoom: 18 },
      pins: { type: 'geojson', data: empty },
    },
    layers: [...ground, ...routeLayers, ...labels, blocker],
  }
}

type Pin = { id: string; anchor: HTMLDivElement; button: HTMLButtonElement; marker: maplibregl.Marker; priority: number }

export default function VectorMap(props: Props) {
  const { trips, tripId, dayIndex, stopId, hoverId, hoverStopId } = props
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [zoom, setZoom] = useState(5)
  const latest = useRef(props)
  useEffect(() => { latest.current = props })
  const pins = useRef<Pin[]>([])
  const fitRef = useRef<(motion: boolean) => void>(() => {})
  const fitted = useRef(false)

  const trip = trips.find((x) => x.id === tripId) ?? null
  const day = trip && dayIndex !== null ? trip.days[dayIndex] ?? null : null
  const stop = trip?.stops.find((s) => s.id === stopId) ?? null

  // One persistent map for the whole visit: trip, day and stop changes only move the camera and restyle data.
  useEffect(() => {
    const element = container.current
    if (!element) return
    let instance: maplibregl.Map
    try {
      instance = new maplibregl.Map({
        container: element, style: style(), center: [-117, 40], zoom: 4.2, attributionControl: false,
        localIdeographFontFamily: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false,
        scrollZoom: true, cooperativeGestures: false,
        fadeDuration: reducedMotion() ? 0 : 250, renderWorldCopies: true,
      })
    } catch (error) {
      if (import.meta.env.DEV) console.error('[vector map]', error)
      latest.current.onFail('webgl')
      return
    }
    instance.touchZoomRotate.disableRotation()
    instance.keyboard.disableRotation()
    instance.setMissingStyleImageResolver((image) => {
      const made = image === 'clarity-shield' ? roundedImage('#ffffff', '#c9c3b8', 4) : image === 'clarity-blocker' ? dotImage() : null
      if (made && !instance.hasImage(image)) instance.addImage(image, made.data, made.options)
    })
    instance.addControl(new maplibregl.ScaleControl({ unit: brand.units === 'mi' ? 'imperial' : 'metric', maxWidth: 90 }), 'bottom-left')
    const compact = element.clientWidth < 640
    instance.addControl(new maplibregl.AttributionControl({ compact }), 'bottom-right')
    // A small map keeps its credits behind the (i) button instead of covering the route.
    if (compact) instance.once('idle', () => element.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
    const canvas = instance.getCanvas()
    canvas.setAttribute('aria-label', t('Journey map. Use arrow keys to pan and plus or minus to zoom.', '旅行地图。使用方向键平移，加减键缩放。'))

    // The vector tiles come from the network. If they never arrive, hand over to the bundled overview map.
    let healthy = false
    let disposed = false
    const fail = () => { if (!healthy && !disposed) latest.current.onFail('network') }
    const timer = window.setTimeout(fail, 15000)
    instance.on('sourcedata', (event) => {
      if (event.sourceId === 'omt' && event.tile) { healthy = true; clearTimeout(timer) }
    })
    instance.on('error', (event) => {
      const source = (event as { sourceId?: string }).sourceId
      if (!healthy && (source === 'omt' || /fetch|network|tilejson/i.test(String(event.error?.message)))) fail()
    })
    // remove() releases the context on purpose, so only a loss while the map is in use counts.
    const lost = () => { if (!disposed) latest.current.onFail('webgl') }
    canvas.addEventListener('webglcontextlost', lost)

    // Reader input always wins over a scripted camera flight.
    const interrupt = () => { if (instance.isMoving()) instance.stop() }
    element.addEventListener('pointerdown', interrupt, { passive: true })
    instance.on('zoomend', () => setZoom(instance.getZoom()))
    let size = [element.clientWidth, element.clientHeight]
    const observer = new ResizeObserver(() => {
      if (size[0] === element.clientWidth && size[1] === element.clientHeight) return
      size = [element.clientWidth, element.clientHeight]
      instance.resize()
      fitRef.current(false)
    })
    observer.observe(element)
    instance.on('load', () => setMap(instance))
    // data-idle marks a settled camera with its tiles drawn (used by browser checks and screenshots).
    instance.on('idle', () => { element.dataset.idle = 'true' })
    instance.on('movestart', () => { delete element.dataset.idle })
    return () => {
      disposed = true
      clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', lost)
      observer.disconnect()
      element.removeEventListener('pointerdown', interrupt)
      setMap(null)
      instance.remove()
    }
  }, [])

  // Route geometry straight from the trip files, one feature per trip.
  const routeData = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: trips.filter((x) => x.segments.length).map((x, key) => ({
      type: 'Feature' as const,
      properties: { key, trip: x.id },
      geometry: { type: 'MultiLineString' as const, coordinates: x.segments.map(unwrap) },
    })),
  }), [trips])

  useEffect(() => {
    if (!map) return
    ;(map.getSource('routes') as GeoJSONSource).setData(routeData)
  }, [map, routeData])

  // Route clicks open a trip; hovering a line highlights its card.
  useEffect(() => {
    if (!map) return
    const idOf = (event: maplibregl.MapLayerMouseEvent) => event.features?.[0]?.properties?.trip as string | undefined
    const click = (event: maplibregl.MapLayerMouseEvent) => { const id = idOf(event); if (id && id !== latest.current.tripId) latest.current.onTrip(id) }
    const move = (event: maplibregl.MapLayerMouseEvent) => {
      const id = idOf(event)
      map.getCanvas().style.cursor = id && id !== latest.current.tripId ? 'pointer' : ''
      if (id !== latest.current.tripId) latest.current.onHover(id ?? null)
    }
    const leave = () => { map.getCanvas().style.cursor = ''; latest.current.onHover(null) }
    map.on('click', 'route-hit', click)
    map.on('mousemove', 'route-hit', move)
    map.on('mouseleave', 'route-hit', leave)
    return () => { map.off('click', 'route-hit', click); map.off('mousemove', 'route-hit', move); map.off('mouseleave', 'route-hit', leave) }
  }, [map])

  // Emphasis: the open or hovered trip is drawn strong, the others recede.
  useEffect(() => {
    if (!map) return
    const focus = tripId ?? hoverId
    const segments = trip && day?.segments?.length ? day.segments.map(unwrap) : []
    for (const feature of routeData.features) {
      const id = feature.properties.trip
      // With a day open, the rest of its trip recedes and the day's own line carries the emphasis.
      let emphasis = 'normal'
      if (tripId && id !== tripId) emphasis = 'background'
      else if ((focus && id !== focus) || segments.length) emphasis = 'dim'
      map.setFeatureState({ source: 'routes', id: feature.properties.key }, { emphasis })
    }
    ;(map.getSource('day') as GeoJSONSource).setData({ type: 'FeatureCollection', features: segments.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: segments } }] : [] })
  }, [map, routeData, tripId, hoverId, trip, day])

  // Place pills: trips on the index, stops on a trip. They are DOM buttons, so they are reachable by
  // keyboard and touch; lower-priority pills collapse to dots when they collide.
  useEffect(() => {
    if (!map) return
    const made: Pin[] = []
    const add = (id: string, at: Coordinate, label: string, html: string, priority: number, kind: 'trip' | 'stop', activate: () => void, hover: (on: boolean) => void) => {
      const anchor = document.createElement('div')
      anchor.className = 'vector-map__pin-anchor'
      anchor.dataset.kind = kind
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'vector-map__pin'
      button.innerHTML = html
      button.addEventListener('click', (event) => { event.stopPropagation(); activate() })
      button.addEventListener('pointerenter', () => hover(true))
      button.addEventListener('pointerleave', () => hover(false))
      button.addEventListener('focus', () => hover(true))
      button.addEventListener('blur', () => hover(false))
      anchor.append(button)
      const marker = new maplibregl.Marker({ element: anchor, anchor: 'bottom', offset: [0, -3] }).setLngLat(at).addTo(map)
      made.push({ id, anchor, button, marker, priority })
      return { label, at }
    }
    const labels: { label: string; at: Coordinate }[] = []
    const text = (value: string) => { const span = document.createElement('span'); span.textContent = value; return span.outerHTML }
    if (!trip) {
      for (const [index, x] of trips.entries()) {
        const at = anchorOf(x)
        if (!at) continue
        labels.push(add(x.id, at, x.title, text(x.title), trips.length - index, 'trip',
          () => latest.current.onTrip(x.id), (on) => latest.current.onHover(on ? x.id : null)))
      }
    } else {
      const overnight = new Set(trip.days.slice(0, -1).map((d) => d.stopIds.at(-1)))
      for (const [index, s] of trip.stops.entries()) {
        const ends = index === 0 || index === trip.stops.length - 1
        labels.push(add(s.id, s.coordinates, s.name, (overnight.has(s.id) ? MOON : '') + text(s.name), (ends ? 2 : 0) + (overnight.has(s.id) ? 1 : 0), 'stop',
          () => latest.current.onStop(s.id), (on) => latest.current.onHoverStop?.(on ? s.id : null)))
      }
    }
    pins.current = made
    ;(map.getSource('pins') as GeoJSONSource).setData({ type: 'FeatureCollection', features: labels.map(({ label, at }) => ({ type: 'Feature', properties: { label }, geometry: { type: 'Point', coordinates: at } })) })
    let pending = 0
    const tidy = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        const rank = (p: Pin) => p.priority + (p.button.dataset.active === 'true' ? 8 : 0) + (p.button.dataset.hover === 'true' ? 6 : 0) - (p.button.dataset.dim === 'true' ? 4 : 0)
        const order = [...made].sort((a, b) => rank(b) - rank(a))
        declutter(order.map(({ anchor, marker }) => { const p = map.project(marker.getLngLat()); return { element: anchor, x: p.x, y: p.y } }), 3)
      })
    }
    map.on('move', tidy)
    tidy()
    return () => { cancelAnimationFrame(pending); map.off('move', tidy); for (const p of made) p.marker.remove(); pins.current = [] }
  }, [map, trips, trip])

  const overnightTitle = t('Overnight', '过夜')
  useEffect(() => {
    if (!trip) return
    const overnight = new Set(trip.days.slice(0, -1).map(d => d.stopIds.at(-1)))
    for (const pin of pins.current) {
      if (overnight.has(pin.id)) pin.button.title = overnightTitle
    }
  }, [map, trip, overnightTitle])

  // Pill state follows the route, the open day and the hovered card.
  useEffect(() => {
    for (const pin of pins.current) {
      const kind = pin.anchor.dataset.kind
      const active = kind === 'stop' ? pin.id === stopId : false
      const hovered = kind === 'stop' ? pin.id === hoverStopId : pin.id === hoverId
      const dim = kind === 'stop' ? !!day && !day.stopIds.includes(pin.id) : !!hoverId && pin.id !== hoverId
      pin.button.dataset.active = String(active)
      pin.button.dataset.hover = String(hovered)
      pin.button.dataset.dim = String(dim)
      pin.anchor.style.zIndex = active ? '4' : hovered ? '3' : dim ? '' : '1'
      if (kind === 'stop') pin.button.setAttribute('aria-pressed', String(active))
    }
    map?.fire('move')
  }, [map, trip, stopId, hoverStopId, hoverId, day])

  // Camera: whole atlas, one trip, one day or one stop.
  const positions = useMemo((): Coordinate[] => {
    if (stop) return [stop.coordinates]
    if (day && trip) {
      const points = [...(day.segments?.flat() ?? []), ...trip.stops.filter((s) => day.stopIds.includes(s.id)).map((s) => s.coordinates)]
      if (points.length) return points
    }
    return (trip ? [trip] : trips).flatMap(allCoordinates)
  }, [stop, day, trip, trips])

  useEffect(() => {
    if (!map) return
    const fit = (motion: boolean) => {
      map.stop()
      const box = map.getContainer()
      const narrow = box.clientWidth < 520
      const padding = { top: narrow ? 48 : 84, bottom: narrow ? 32 : 48, left: narrow ? 24 : 48, right: narrow ? 60 : 72 }
      if (!positions.length) { map.jumpTo({ center: [-117, 40], zoom: 4.2 }); return }
      const line = unwrap(positions)
      const bounds = line.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(line[0], line[0]))
      // In the western demo collection the coast and the ocean are part of the context.
      if (!trip && trips.length > 1 && trips.every((x) => x.demo) && line.every(([lon, lat]) => lon > -126 && lon < -105 && lat > 30 && lat < 50)) bounds.extend([bounds.getWest() - 2.5, bounds.getCenter().lat])
      const maxZoom = stop ? 10 : 10
      const animate = motion && !reducedMotion()
      if (stop) map.easeTo({ center: stop.coordinates, zoom: Math.max(map.getZoom(), maxZoom), padding, duration: animate ? 900 : 0 })
      else map.fitBounds(bounds, { padding, maxZoom, duration: animate ? 900 : 0, essential: false })
    }
    fitRef.current = fit
    fit(fitted.current)
    fitted.current = true
  }, [map, positions, trip, trips, stop])

  // Hide basemap labels that a pill on screen already names.
  useEffect(() => {
    if (!map) return
    const names = trip ? trip.stops.map((s) => s.name) : []
    const filter = ['!', ['in', ['coalesce', ['get', 'name_en'], ['get', 'name']], ['literal', names]]]
    for (const id of CLARITY_PLACE_LAYERS) {
      // Clarity place filters are ['all', classFilter, placeFilter]; swap the trailing place filter.
      const base = map.getFilter(id) as unknown[] | undefined
      if (base?.[0] === 'all') map.setFilter(id, all(...(base.slice(1, -1) as FilterSpecification[]), filter as FilterSpecification))
    }
  }, [map, trip])

  // Wait for the first settled frame after fitting the trip and drawing its routes.
  useEffect(() => {
    if (!map) return
    const ready = () => latest.current.onReady()
    map.once('idle', ready)
    map.triggerRepaint()
    return () => { map.off('idle', ready) }
  }, [map])

  const step = (delta: number) => map && map.stop().zoomTo(map.getZoom() + delta, { duration: reducedMotion() ? 0 : 250 })
  return <>
    <div className="vector-map" ref={container} role="region" aria-label={t('Journey map', '旅行地图')} />
    <div className="vector-map__tools" role="group" aria-label={t('Map controls', '地图工具')}>
      <button type="button" aria-label={t('Zoom in', '放大')} title={t('Zoom in', '放大')} onClick={() => step(1)} disabled={zoom >= 18}>+</button>
      <button type="button" aria-label={t('Zoom out', '缩小')} title={t('Zoom out', '缩小')} onClick={() => step(-1)} disabled={zoom <= 1}>−</button>
      <button type="button" aria-label={t('Reset map view', '还原地图视野')} title={t('Reset map view', '还原地图视野')} onClick={() => fitRef.current(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
      </button>
    </div>
  </>
}
