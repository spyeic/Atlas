import { useMemo } from 'react'
import type { Coordinate, Trip } from '../contract'
import { vtName } from './format'
import { coverHeight, coverWidth, journeyCoverMap } from './journey-cover-map'

type Label = { name: string; at: Coordinate; side?: 'left' | 'right' }
const landmarks: Record<string, Label[]> = {
  'oregon-coast-loop': [
    { name: 'Seattle', at: [-122.35, 47.625] },
    { name: 'Portland', at: [-122.68, 45.52] },
    { name: 'Yachats', at: [-124.1, 44.311], side: 'left' },
  ],
  'cascade-california-loop': [
    { name: 'Seattle', at: [-122.35, 47.625] },
    { name: 'Cascade Range', at: [-120.8, 44.15] },
    { name: 'Davis', at: [-121.743, 38.546] },
  ],
  'florida-keys-loop': [
    { name: 'Miami', at: [-80.192, 25.775] },
    { name: 'Florida Bay', at: [-81.04, 25.133], side: 'left' },
    { name: 'Key West', at: [-81.8, 24.555], side: 'left' },
  ],
  'california-coast-to-davis': [
    { name: 'Davis', at: [-121.743, 38.546] },
    { name: 'Monterey Bay', at: [-121.98, 36.81], side: 'left' },
    { name: 'Santa Barbara', at: [-119.698, 34.421], side: 'left' },
    { name: 'Anaheim', at: [-117.914, 33.836] },
  ],
  'san-diego-la-jolla-loop': [
    { name: 'Anaheim', at: [-117.914, 33.836] },
    { name: 'La Jolla Cove', at: [-117.271, 32.85], side: 'left' },
    { name: 'San Diego', at: [-117.161, 32.715] },
  ],
}

export default function JourneyMapCover({ trip }: { trip: Trip }) {
  const map = useMemo(() => journeyCoverMap(trip.segments), [trip.segments])
  const route = 'var(--route, #0a7cff)'
  return (
    <div className="journey__photo journey__map-cover" style={{ viewTransitionName: vtName('glyph', trip.id) }} aria-hidden="true">
      <svg viewBox={`0 0 ${coverWidth} ${coverHeight}`} width="100%" height="100%" display="block" preserveAspectRatio="xMidYMid slice" focusable="false">
        {map && <>
          {map.sheets.map(({ file, ...bounds }) => (
            <image key={`${file} ${bounds.x}`} href={import.meta.env.BASE_URL + 'cartography/' + file} {...bounds} preserveAspectRatio="none" />
          ))}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={map.path} stroke="#fff" strokeWidth={5.5} />
            <path d={map.path} stroke={route} strokeWidth={3} />
          </g>
          <circle cx={map.end[0]} cy={map.end[1]} r={3.1} fill={route} stroke="#fff" strokeWidth={1.3} />
          <circle cx={map.start[0]} cy={map.start[1]} r={3.8} fill="#fff" stroke={route} strokeWidth={1.7} />
          <g fontFamily="var(--sans, sans-serif)" fontSize={11} fontWeight={600} fill="#394550" stroke="#fff" strokeWidth={2.6} strokeLinejoin="round" paintOrder="stroke">
            {(landmarks[trip.id] ?? []).map(({ name, at, side }) => {
              const [x, y] = map.locate(at)
              if (x < 12 || x > coverWidth - 12 || y < 12 || y > coverHeight - 12) return null
              return <text key={name} x={x + (side === 'left' ? -7 : 7)} y={y - 5} textAnchor={side === 'left' ? 'end' : 'start'}>{name}</text>
            })}
          </g>
        </>}
      </svg>
    </div>
  )
}
