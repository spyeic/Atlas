import { t } from '../language'
import { brand } from '../brand'
import type { Trip } from '../contract'
import { dateRange, distance, plural, totalDistance, vtName } from './format'
import JourneyMapCover from './JourneyMapCover'
import { href } from './route'

type Props = {
  trips: Trip[]
  hoverId: string | null
  missing: string | null
  onHover: (id: string | null) => void
}

export default function TripIndex({ trips, hoverId, missing, onHover }: Props) {
  const days = trips.reduce((n, t) => n + t.days.length, 0)
  const stops = trips.reduce((n, t) => n + t.stops.length, 0)
  const total = totalDistance(trips)
  // The atlas totals read as one sentence rather than a row of big numbers.
  const totals = [plural(trips.length, 'journey'), total, days ? plural(days, 'day') : null, stops ? plural(stops, 'stop') : null].filter(Boolean) as string[]
  const summary = t(
    totals.length > 1 ? `${totals.slice(0, -1).join(', ')} and ${totals.at(-1)}.` : `${totals[0]}.`,
    `共 ${totals.join('，')}。`,
  )

  return (
    <div className="index">
      {missing && (
        <p className="notice" role="status">
          {t('Journey not found', '未找到旅行')} <q>{missing}</q>
        </p>
      )}

      <p className="index__intro">{t(brand.introduction, '沿着地图上的路线，翻看每一天的风景和途中停靠的地方。')}</p>
      {trips.length > 0 && <p className="index__totals">{summary}</p>}

      <section aria-labelledby="index-list-heading">
        <h2 className="section-heading" id="index-list-heading">
          <span>{t('Index of journeys', '旅行目录')}</span>
        </h2>

        {trips.length === 0 ? (
          <div className="empty">
            <p className="empty__title">{t('The atlas is still blank.', '还没有旅行记录')}</p>
            <p>{t('Add a GeoJSON route in', '请将 GeoJSON 路线文件放入')} <code>content/trips/</code></p>
          </div>
        ) : (
          <ol className="journeys" onPointerLeave={() => onHover(null)}>
            {trips.map((trip) => {
              const when = dateRange(trip.startDate, trip.endDate, 'short')
              const miles = distance(trip.distanceKm)
              return (
                <li key={trip.id} className="journey" data-active={hoverId === trip.id || undefined} onPointerEnter={() => onHover(trip.id)}>
                  <article className="journey__card">
                    <JourneyMapCover trip={trip} />
                    <p className="journey__region">{trip.region}</p>
                    <h3 className="journey__title" style={{ viewTransitionName: vtName('title', trip.id) }}>
                      <a className="journey__link" href={href(trip.id)} data-trip-link={trip.id} onFocus={() => onHover(trip.id)} onBlur={() => onHover(null)}>
                        {trip.title}
                      </a>
                    </h3>
                    <p className="journey__meta">
                      {[when, miles, trip.days.length ? plural(trip.days.length, 'day') : null].filter(Boolean).map((part) => <span key={part}>{part}</span>)}
                      {trip.demo && <span className="tag">{t('Demo', '示例')}</span>}
                    </p>
                    {trip.description && <p className="journey__lede">{trip.description}</p>}
                  </article>
                </li>
              )
            })}
          </ol>
        )}
      </section>

    </div>
  )
}
