import type { ExpressionSpecification, FilterSpecification, SourceSpecification } from 'maplibre-gl'

/** Shared building blocks for the MapLibre maps: the homepage atlas and the style comparison page. */

export type Lang = 'zh-CN' | 'en'

/** Free, credential-free vector tiles in the OpenMapTiles schema. https://openfreemap.org */
export const OPENFREEMAP = 'https://tiles.openfreemap.org'
export const ATTRIBUTION = {
  vector: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>',
  terrain: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a>',
  route: '<a href="https://project-osrm.org/" target="_blank" rel="noopener">OSRM</a>',
}

/** The OpenMapTiles vector source and its glyphs and sprite, all from OpenFreeMap without a key. */
export const VECTOR = {
  glyphs: OPENFREEMAP + '/fonts/{fontstack}/{range}.pbf',
  sprite: OPENFREEMAP + '/sprites/ofm_f384/ofm',
  source: { type: 'vector', url: OPENFREEMAP + '/planet', attribution: ATTRIBUTION.vector } as SourceSpecification,
}

/** Public Terrarium-encoded elevation tiles on AWS Open Data. No key required. */
export function demSource(): SourceSpecification {
  return {
    type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
    tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
    attribution: ATTRIBUTION.terrain,
  }
}

export const FONT = { regular: ['Noto Sans Regular'], bold: ['Noto Sans Bold'], italic: ['Noto Sans Italic'] }

/** Place names follow the interface language, falling back to the local (English) name. */
export function nameExpr(lang: Lang, strict = false): ExpressionSpecification {
  if (lang === 'en') return ['coalesce', ['get', 'name_en'], ['get', 'name']]
  // OSM's name:zh sometimes lists variants ("洛杉矶;洛杉磯"); the first is normally the Simplified form.
  // Minor features (strict) use only explicit Simplified names, since their generic name:zh is often
  // Traditional or an ad-hoc transliteration; they fall back to the local name instead.
  const zh: ExpressionSpecification = strict ? ['coalesce', ['get', 'name:zh-Hans'], ''] : ['coalesce', ['get', 'name:zh-Hans'], ['get', 'name:zh'], '']
  const first: ExpressionSpecification = ['case', ['in', ';', zh], ['slice', zh, 0, ['index-of', ';', zh]], zh]
  // A name written only in Traditional characters reads as an error in a Simplified interface,
  // so those fall back to the local name too.
  const traditional: ExpressionSpecification = ['any', ...TRADITIONAL.map((ch): ExpressionSpecification => ['in', ch, first])]
  return ['case', ['any', ['==', zh, ''], traditional], ['coalesce', ['get', 'name_en'], ['get', 'name']], first]
}

/** Traditional-only characters common in Chinese transliterations of western place names. */
const TRADITIONAL = [...'聖維蘭爾馬諾納東亞灣魯華頓羅島縣鎮達貝瑪麗薩奧門灘國愛蘇費爾託倫藍處區'].filter((ch, i, all) => all.indexOf(ch) === i)

/** Layers tagged with this metadata get their text-field refreshed when the language changes. */
export const NAME_META = { 'milemark:name': true }

export const z = (...stops: number[]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification
export const zl = (...stops: (number | string)[]): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as ExpressionSpecification

export const is = (key: string, ...values: (string | number)[]): FilterSpecification =>
  ['match', ['get', key], values, true, false] as unknown as FilterSpecification
export const all = (...filters: FilterSpecification[]): FilterSpecification => ['all', ...filters] as FilterSpecification
export const notTunnel: FilterSpecification = ['!=', ['get', 'brunnel'], 'tunnel']
export const isPolygon: FilterSpecification = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false]
export const isPoint: FilterSpecification = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false]
export const isLine: FilterSpecification = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false]

export const ROAD_CLASSES = {
  motorway: ['motorway'], trunk: ['trunk'], primary: ['primary'], secondary: ['secondary', 'tertiary'],
  minor: ['minor', 'service', 'unclassified', 'residential', 'living_street'], track: ['track'], path: ['path', 'pedestrian'],
}

export function roadFilter(classes: string[], extra?: FilterSpecification): FilterSpecification {
  const base = all(isLine, is('class', ...classes), notTunnel, ['!=', ['get', 'ramp'], 1] as FilterSpecification)
  return extra ? all(base, extra) : base
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch { return false }
}

/** Draws a rounded-rect image for `icon-text-fit` shields and pills. */
export function roundedImage(fill: string, stroke: string, radius = 5, size = 24, ratio = 2) {
  const px = size * ratio
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const s = ratio, inset = 1 * s
  ctx.beginPath()
  ctx.roundRect(inset, inset, px - inset * 2, px - inset * 2, radius * s)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = 1.5 * s
  ctx.strokeStyle = stroke
  ctx.stroke()
  const data = ctx.getImageData(0, 0, px, px)
  const stretch = (radius + 2) * s
  return { data, options: { pixelRatio: ratio, stretchX: [[stretch, px - stretch]] as [number, number][], stretchY: [[stretch, px - stretch]] as [number, number][], content: [stretch - s, stretch - s, px - stretch + s, px - stretch + s] as [number, number, number, number] } }
}

/** A filled circle, used invisibly to reserve label space around waypoints. */
export function dotImage(diameter = 24, ratio = 2) {
  const px = diameter * ratio
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.beginPath(); ctx.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); ctx.fillStyle = '#000'; ctx.fill()
  return { data: ctx.getImageData(0, 0, px, px), options: { pixelRatio: ratio } }
}

/** A diagonal hatch used as a fill pattern. */
export function hatchImage(color: string, size = 8, ratio = 2) {
  const px = size * ratio
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.strokeStyle = color
  ctx.lineWidth = 1 * ratio
  ctx.beginPath()
  for (const o of [-px, 0, px]) { ctx.moveTo(o, px); ctx.lineTo(o + px, 0) }
  ctx.stroke()
  return { data: ctx.getImageData(0, 0, px, px), options: { pixelRatio: ratio } }
}

/** A direction chevron for line symbols. */
export function chevronImage(color: string, ratio = 2) {
  const w = 10 * ratio, h = 10 * ratio
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2 * ratio
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(3 * ratio, 2 * ratio); ctx.lineTo(7 * ratio, 5 * ratio); ctx.lineTo(3 * ratio, 8 * ratio); ctx.stroke()
  return { data: ctx.getImageData(0, 0, w, h), options: { pixelRatio: ratio } }
}

/**
 * Hide overlapping DOM markers behind compact dots. Earlier entries win, so callers sort
 * by priority (selected, overnight and endpoints first).
 */
export function declutter(entries: { element: HTMLElement; x: number; y: number }[], pad = 4) {
  const placed: DOMRect[] = []
  for (const entry of entries) {
    entry.element.dataset.compact = 'false'
    const box = entry.element.firstElementChild?.getBoundingClientRect()
    if (!box) continue
    const w = box.width, h = box.height
    const rect = new DOMRect(entry.x - w / 2, entry.y - h, w, h)
    const hit = placed.some((r) => rect.left < r.right + pad && rect.right > r.left - pad && rect.top < r.bottom + pad && rect.bottom > r.top - pad)
    if (hit) entry.element.dataset.compact = 'true'
    else placed.push(rect)
  }
}
