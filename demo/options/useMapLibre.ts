import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MapLibreMap, StyleImageMetadata, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre derives its worker URL at runtime, which bundlers cannot see, so emit the worker as an asset.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { cameraPadding, chevronImage, dotImage, hatchImage, reducedMotion, roundedImage, supportsWebGL } from './map-kit'
import type { Preview } from './preview'

maplibregl.setWorkerUrl(workerUrl)

export type Camera = { center: [number, number]; zoom: number; bearing: number; pitch: number }

/** Lets the comparison keep three maps on one camera: whichever map the reader touched last leads. */
export class CameraBus {
  enabled = true
  leader: string | null = null
  private listeners = new Map<string, (camera: Camera) => void>()
  join(id: string, apply: (camera: Camera) => void) {
    this.listeners.set(id, apply)
    return () => { this.listeners.delete(id) }
  }
  publish(id: string, camera: Camera) {
    if (!this.enabled || this.leader !== id) return
    for (const [other, apply] of this.listeners) if (other !== id) apply(camera)
  }
}

const IMAGES: Record<string, () => { data: ImageData; options: Partial<StyleImageMetadata> } | null> = {
  'clarity-shield': () => roundedImage('#ffffff', '#c9c3b8', 4),
  'clarity-blocker': () => dotImage(),
  'road-hatch': () => hatchImage('#3f7f37'),
  'road-chevron': () => chevronImage('#ffffff'),
}

export type MapHandle = {
  map: MapLibreMap
  /** Fit the whole route with the shared padding. */
  reset: (animate?: boolean) => void
  fit: (coordinates: [number, number][], options?: { maxZoom?: number; animate?: boolean }) => void
}

type Options = {
  id: string
  preview: Preview
  style: StyleSpecification
  bus?: CameraBus
}

export function useMapLibre({ id, preview, style, bus }: Options) {
  const container = useRef<HTMLDivElement>(null)
  const [handle, setHandle] = useState<MapHandle | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef({ preview, style })
  useEffect(() => { latest.current = { preview, style } })

  useEffect(() => {
    const element = container.current
    if (!element) return
    if (!supportsWebGL()) { setFailed(true); return }
    const { preview: initial, style: initialStyle } = latest.current
    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container: element, style: initialStyle,
        bounds: initial.bounds, fitBoundsOptions: { padding: cameraPadding(element.clientWidth, element.clientHeight) },
        localIdeographFontFamily: '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
        attributionControl: false, maxPitch: 70, fadeDuration: reducedMotion() ? 0 : 250, dragRotate: true, pitchWithRotate: true,
      })
    } catch {
      setFailed(true)
      return
    }
    map.setMissingStyleImageResolver((image) => {
      const made = IMAGES[image]?.()
      if (made && !map.hasImage(image)) map.addImage(image, made.data, made.options)
    })
    // Narrow maps keep credits behind a collapsed button in the free top-left corner; wide maps show them in full.
    let attribution: maplibregl.AttributionControl | null = null
    let compact: boolean | null = null
    const placeAttribution = () => {
      const next = element.clientWidth < 760
      if (next === compact) return
      compact = next
      if (attribution) map.removeControl(attribution)
      attribution = new maplibregl.AttributionControl({ compact: next })
      map.addControl(attribution, next ? 'top-left' : 'bottom-right')
      if (next) map.once('idle', () => element.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
    }
    placeAttribution()
    const camera = (): Camera => {
      const c = map.getCenter()
      return { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }
    }
    let applying = false
    const leave = bus?.join(id, (next) => {
      applying = true
      map.jumpTo(next)
      applying = false
    })
    const lead = () => { if (bus) bus.leader = id }
    const panel = element.closest('[data-option]') ?? element
    for (const type of ['pointerdown', 'wheel', 'keydown', 'focusin', 'touchstart']) panel.addEventListener(type, lead, { passive: true })
    map.on('move', () => { if (!applying) bus?.publish(id, camera()) })
    // Any reader input stops a scripted camera flight so the map stays interruptible.
    const interrupt = () => { if (map.isMoving()) map.stop() }
    element.addEventListener('pointerdown', interrupt, { passive: true })
    element.addEventListener('wheel', interrupt, { passive: true })

    const padding = () => cameraPadding(element.clientWidth, element.clientHeight)
    const fit = (coordinates: [number, number][], options: { maxZoom?: number; animate?: boolean } = {}) => {
      if (!coordinates.length) return
      const bounds = coordinates.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coordinates[0], coordinates[0]))
      map.fitBounds(bounds, { padding: padding(), maxZoom: options.maxZoom ?? 13, bearing: map.getBearing(), pitch: map.getPitch(), animate: (options.animate ?? true) && !reducedMotion(), duration: 900 })
    }
    const reset = (animate = true) => {
      map.fitBounds(latest.current.preview.bounds, { padding: padding(), bearing: 0, pitch: 0, animate: animate && !reducedMotion(), duration: 900 })
    }
    let size = [element.clientWidth, element.clientHeight]
    const observer = new ResizeObserver(() => {
      if (size[0] === element.clientWidth && size[1] === element.clientHeight) return
      size = [element.clientWidth, element.clientHeight]
      map.resize()
      placeAttribution()
    })
    observer.observe(element)
    map.on('load', () => setHandle({ map, reset, fit }))
    if (import.meta.env.DEV) Object.assign(window, { ['map_' + id]: map })
    map.on('error', (event) => {
      if (import.meta.env.DEV) console.error('[map ' + id + ']', event.error?.message)
      if (!map.loaded() && /webgl/i.test(String(event.error?.message))) setFailed(true)
    })
    return () => {
      observer.disconnect()
      leave?.()
      for (const type of ['pointerdown', 'wheel', 'keydown', 'focusin', 'touchstart']) panel.removeEventListener(type, lead)
      element.removeEventListener('pointerdown', interrupt)
      element.removeEventListener('wheel', interrupt)
      setHandle(null)
      map.remove()
    }
  }, [id, bus])

  // Language changes swap names in place; the diff keeps the camera, images and feature state.
  useEffect(() => {
    if (handle) handle.map.setStyle(style, { diff: true })
  }, [handle, style])

  return { container, handle, failed }
}
