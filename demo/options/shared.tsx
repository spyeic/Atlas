import { t } from '../../src/language'
import type { Lang } from './map-kit'
import type { Preview } from './preview'
import type { CameraBus } from './useMapLibre'

export type OptionProps = { preview: Preview; lang: Lang; bus?: CameraBus }

export function MapFallback() {
  return <div className="opt-fallback" role="status">
    <p>{t('This browser could not start a WebGL map, which these style previews need.', '此浏览器无法创建 WebGL 地图，风格预览需要 WebGL。')}</p>
    <a href="../">{t('Open the current atlas', '打开当前地图集')}</a>
  </div>
}

/** A tiny locator drawn from the route itself: the whole trip in grey, the stop's day in ink, the stop as a dot. */
export function RouteThumb({ preview, stopId, size = 88 }: { preview: Preview; stopId: string; size?: number }) {
  const [[w, s], [e, n]] = preview.bounds
  const k = Math.cos(((s + n) / 2) * Math.PI / 180)
  const spanX = (e - w) * k, spanY = n - s
  const scale = (size - 16) / Math.max(spanX, spanY)
  const ox = (size - spanX * scale) / 2, oy = (size - spanY * scale) / 2
  const project = ([lon, lat]: [number, number]) => [ox + (lon - w) * k * scale, oy + (n - lat) * scale].map((v) => Math.round(v * 10) / 10).join(',')
  const stop = preview.stops.find((x) => x.id === stopId)
  const day = preview.days.findIndex((d) => d.stops.some((x) => x.id === stopId))
  const path = (coords: [number, number][]) => coords.filter((_, i) => i % 4 === 0 || i === coords.length - 1).map(project).join(' ')
  const [cx, cy] = stop ? project(stop.coordinates).split(',').map(Number) : [0, 0]
  return <svg className="route-thumb" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
    {preview.legs.map((leg) => <polyline key={leg.index} points={path(leg.coordinates)} fill="none" stroke={leg.day === day ? '#222' : '#c9c6c0'} strokeWidth={leg.day === day ? 2.4 : 1.6} strokeLinecap="round" strokeLinejoin="round" />)}
    {stop && <circle cx={cx} cy={cy} r="4.5" fill="#ff385c" stroke="#fff" strokeWidth="2" />}
  </svg>
}
