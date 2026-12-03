import { useMemo } from 'react'
import type { Coordinate, Trip } from '../contract'

type Props = { trip: Trip; width?: number; height?: number; className?: string }

/** A tiny, true-shape sketch of the route — the trip's thumbprint in the index. */
export default function RouteGlyph({ trip, width = 76, height = 48, className }: Props) {
  const shape = useMemo(() => project(trip.segments, width, height, 4), [trip.segments, width, height])
  if (!shape) return null
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <path
        pathLength={1}
        d={shape.d}
        fill="none"
        stroke="var(--route, #0a7cff)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={shape.start[0]} cy={shape.start[1]} r={2.6} fill="#fff" stroke="var(--route, #0a7cff)" strokeWidth={1.5} />
      <circle cx={shape.end[0]} cy={shape.end[1]} r={2.4} fill="var(--route, #0a7cff)" />
    </svg>
  )
}

function project(segments: Coordinate[][], width: number, height: number, pad: number) {
  const points = segments.flat()
  if (points.length < 2) return null
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
  for (const [lon, lat] of points) {
    minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon)
    minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat)
  }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const spanX = Math.max((maxLon - minLon) * k, 1e-6)
  const spanY = Math.max(maxLat - minLat, 1e-6)
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY)
  const offX = (width - spanX * scale) / 2
  const offY = (height - spanY * scale) / 2
  const xy = ([lon, lat]: Coordinate): [number, number] => [
    +(offX + (lon - minLon) * k * scale).toFixed(1),
    +(offY + (maxLat - lat) * scale).toFixed(1),
  ]
  const d = segments
    .filter((segment) => segment.length > 1)
    .map((segment) => {
      const step = Math.max(1, Math.floor(segment.length / 80))
      const sampled = segment.filter((_, i) => i % step === 0 || i === segment.length - 1)
      return sampled.map((p, i) => `${i ? 'L' : 'M'}${xy(p).join(' ')}`).join('')
    })
    .join('')
  const first = segments[0][0]
  const lastSegment = segments[segments.length - 1]
  return { d, xy, start: xy(first), end: xy(lastSegment[lastSegment.length - 1]) }
}

/** The route's shape with one place on it: a locator for stop cards without a photograph. */
export function LocatorGlyph({ trip, at, size = 96, className }: { trip: Trip; at: Coordinate; size?: number; className?: string }) {
  const shape = useMemo(() => project([...trip.segments, [at, at]], size, size, 10), [trip.segments, at, size])
  if (!shape) return null
  const [x, y] = shape.xy(at)
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" focusable="false">
      <path d={shape.d} fill="none" stroke="var(--route, #0a7cff)" strokeOpacity={0.45} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x} cy={y} r={5.5} fill="var(--ink, #17212b)" stroke="#fff" strokeWidth={2.4} />
    </svg>
  )
}
