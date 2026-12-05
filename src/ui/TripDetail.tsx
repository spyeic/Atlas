import { brand } from '../brand'
import { language, t } from '../language'
import { usePrivatePhotos } from '../private-photos'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Stop, Trip } from '../contract'
import Figure from './Figure'
import { coordinateLabel, dateRange, dayDate, distance, plural, vtName } from './format'
import Lightbox from './Lightbox'
import { photoRatio } from './photo-layout'
import PhotoWall from './PhotoWall'
import PrivatePhotos from './PrivatePhotos'
import { holdBackLinkPassword, isLinkPasswordHeldBack, releaseLinkPassword, setPrivateShown, usePrivateShortcut, usePrivateShown } from './private-reveal'
import { href, type Route } from './route'
import TripBar from './TripBar'

type Props = {
  trip: Trip
  route: Route
  plate: number
  plates: number
  previous: Trip | null
  next: Trip | null
  /** Why the route last changed: deep-link loads and map clicks make the list follow. */
  follow: 'load' | 'map' | null
  /** Stop under the pointer or focus, shared with the map's place pills. */
  hoverStopId: string | null
  onHoverStop: (id: string | null) => void
  /** The shared private-album password the address carries (`?pwd=…`), or null. */
  password: string | null
}

export default function TripDetail({ trip, route, plate, plates, previous, next, follow, hoverStopId, onHoverStop, password }: Props) {
  // Memoised so the photo wall measures once per trip, not on every hover re-render.
  const gallery = useMemo(() => trip.photos.filter(photo => photo.src !== trip.cover?.src), [trip])
  const shared = trip.cover ? [trip.cover, ...gallery] : gallery
  // Private photographs join the end of the lightbox's sequence once unlocked, and leave it when locked again.
  const hidden = usePrivatePhotos(trip.id)
  // Private photographs are sealed without alt text, so each is named by its place in the private set, in the current
  // language. Its caption stays empty: the lightbox already shows the count and the Private stamp. Memoised like the
  // gallery so the private wall does not re-measure on every hover.
  const privatePhotos = useMemo(() => hidden.photos.map((photo, i, all) => photo.alt ? photo : {
    ...photo,
    alt: t(`Private photograph ${i + 1} of ${all.length}`, `私密照片，第 ${i + 1} 张，共 ${all.length} 张`),
    caption: photo.caption ?? '',
  }), [hidden.photos, language])
  const lightboxPhotos = privatePhotos.length ? [...shared, ...privatePhotos] : shared

  const [lightbox, setLightbox] = useState<number | null>(null)

  // The private section stays hidden until the brand's private shortcut (Ctrl or ⌘ with a letter) is pressed on a
  // journey that has one, or the address carries the password. Pressed again, even from the lightbox, the shortcut puts
  // the section away and locks the photographs, so they can be hidden in a moment; the address's password then waits
  // until the shortcut shows the section again.
  const privateShown = usePrivateShown() || !brand.privateKey
  useEffect(() => {
    if (hidden.hasPrivatePhotos && password !== null && !isLinkPasswordHeldBack(password)) setPrivateShown(true)
  }, [hidden.hasPrivatePhotos, password])

  const privateSection = useRef<HTMLElement>(null)
  const arriving = useRef(false)
  const leaving = useRef(false)
  const hiding = useRef(false)
  usePrivateShortcut(brand.privateKey, async () => {
    if (leaving.current) return
    // A modal lightbox would keep focus from reaching the section, and may be showing private photographs.
    setLightbox(null)
    if (!privateShown) {
      arriving.current = true
      releaseLinkPassword()
      setPrivateShown(true)
      return
    }
    const section = privateSection.current
    leaving.current = true
    if (section && !prefersReducedMotion()) {
      await section.animate([{ opacity: 1 }, { opacity: 0, translate: '0 -0.3rem' }],
        { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})
    }
    leaving.current = false
    hiding.current = true
    holdBackLinkPassword(password)
    hidden.lock()
    setPrivateShown(false)
  }, hidden.hasPrivatePhotos)

  // Shown by the shortcut: the section rises into place, scrolls into view clear of the sticky bars, and the cursor
  // waits in the password field (or on the heading once unlocked). With reduced motion it is simply there.
  // Put away: focus that was in the section, or on a private photograph's lightbox, falls to the journey title.
  useEffect(() => {
    if (!privateShown && hiding.current) {
      hiding.current = false
      if (!document.activeElement || document.activeElement === document.body) {
        document.getElementById('trip-heading')?.focus({ preventScroll: true })
      }
    }
    if (!privateShown || !arriving.current) return
    arriving.current = false
    const section = privateSection.current
    if (!section) return
    const calm = prefersReducedMotion()
    if (!calm) {
      section.animate([{ opacity: 0, translate: '0 0.75rem' }, { opacity: 1, translate: '0 0' }],
        { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
    }
    const field = section.querySelector<HTMLElement>('#private-password')
    const target = field ?? section.querySelector<HTMLElement>('#private-heading')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: field ? 'nearest' : 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [privateShown])
  const { day, stopId } = route
  const stopsById = new Map(trip.stops.map((s) => [s.id, s]))
  const loose = trip.stops.filter((s) => !trip.days.some((d) => d.stopIds.includes(s.id)))
  const when = dateRange(trip.startDate, trip.endDate)
  const miles = distance(trip.distanceKm)
  const listRef = useRef<HTMLDivElement>(null)

  // Keep the selected day or stop visible when it was chosen on the map.
  useEffect(() => {
    if (!follow || (day === null && !stopId)) return
    const target = listRef.current?.querySelector<HTMLElement>(stopId ? '[data-stop-selected]' : '[data-day-selected]')
    if (!target) return
    if (follow === 'map') {
      target.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      return
    }
    // Deep link: wait for fonts so the layout is final, then jump without animation.
    let cancelled = false
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      if (cancelled) return
      // Prefer showing the day heading too, when the stop still fits below it.
      const dayNode = target.closest<HTMLElement>('[data-day-selected]')
      const fits = dayNode && dayNode !== target &&
        (target.querySelector('.stop__link') ?? target).getBoundingClientRect().bottom -
          dayNode.getBoundingClientRect().top < window.innerHeight * 0.45
      ;(fits ? dayNode : target).scrollIntoView({ block: 'start', behavior: 'instant' })
    }))
    return () => { cancelled = true }
  }, [day, stopId, follow])

  return (
    <article className="trip" aria-labelledby="trip-heading" style={{ '--trip': trip.color } as CSSProperties}>
      {/* Without day chips there is no journey bar below, so the crumbs themselves stay at the top. */}
      <nav className="trip__crumbs" aria-label={t('Breadcrumb', '当前位置')} data-sticky={trip.days.length === 0 || undefined}>
        <a href={href(null)} className="back-link">
          <span aria-hidden="true">←</span> {t('Index','目录')}
        </a>
        <span aria-hidden="true" className="trip__plate-no">{t(`${plate} of ${plates}`, `第 ${plate} 段，共 ${plates} 段`)}</span>
      </nav>

      {trip.cover && <Figure photo={trip.cover} className="trip__cover" onOpen={() => setLightbox(0)} priority style={{ viewTransitionName: vtName('glyph', trip.id) }} />}

      <header className="trip__head">
        <p className="trip__region">{trip.region}</p>
        <h1 id="trip-heading" className="trip__title" tabIndex={-1} style={{ viewTransitionName: vtName('title', trip.id) }}>
          {trip.title}
        </h1>
        {trip.demo && (
          <p className="demo-banner demo-banner--inline" role="note">
            <span className="stamp">{t("Demo", '示例')}</span>
            <span>{t("A sample journey for demonstration \u2014 not a record of real travel.", '这是一条用于展示的示例路线。')}</span>
          </p>
        )}
        <dl className="facts">
          {when && <div><dt>{t("When", '日期')}</dt><dd>{when}</dd></div>}
          {miles && <div><dt>{t("Distance", '里程')}</dt><dd>{miles}</dd></div>}
          {trip.days.length > 0 && <div><dt>{t("Length", '行程')}</dt><dd>{plural(trip.days.length, 'day')}{t(', ', '，')}{plural(trip.stops.length, 'stop')}</dd></div>}
        </dl>
      </header>

      {trip.description && <p className="trip__lede">{trip.description}</p>}

      {trip.days.length > 0 && <TripBar trip={trip} day={day} />}

      <div ref={listRef}>
        {trip.days.length > 0 && (
          <section className="itinerary" aria-labelledby="itinerary-heading">
            <h2 className="section-heading" id="itinerary-heading">
              <span>{t("Itinerary", '每日行程')}</span>
              {day !== null && (
                <a className="section-heading__aside mono" href={href(trip.id)}>{t("Show whole route", '查看全程')}</a>
              )}
            </h2>
            <ol className="days">
              {trip.days.map((d, i) => {
                const selected = day === i
                const date = dayDate(trip, i)
                return (
                  <li
                    key={i}
                    className="day"
                    data-selected={selected || undefined}
                    data-dimmed={(day !== null && !selected) || undefined}
                    data-day-selected={selected || undefined}
                  >
                    <h3 className="day__head">
                      <a href={href(trip.id, i)} aria-current={selected && !stopId ? 'step' : undefined}>
                        <span className="day__num mono">{t('Day ', '第 ')}{i + 1}{t('', ' 天')}{date && <span className="day__date"> · {date}</span>}</span>
                        <span className="day__title">{d.title}</span>
                      </a>
                    </h3>
                    {d.description && <p className="day__text">{d.description}</p>}
                    {d.stopIds.length > 0 && (
                      <ol className="stops" aria-label={t(`Stops on day ${i + 1}`, `第 ${i+1} 天的停靠点`)} onPointerLeave={() => onHoverStop(null)}>
                        {d.stopIds.map((id, n) => {
                          const stop = stopsById.get(id)
                          if (!stop) return null
                          return (
                            <StopItem
                              key={id}
                              trip={trip}
                              stop={stop}
                              marker={n + 1}
                              day={i}
                              selected={stopId === id}
                              siblings={d.stopIds}
                              hovered={hoverStopId === id}
                              onHover={onHoverStop}
                              overnight={i < trip.days.length - 1 && n === d.stopIds.length - 1}
                            />
                          )
                        })}
                      </ol>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )}

        {loose.length > 0 && (
          <section className="itinerary" aria-labelledby="loose-heading">
            <h2 className="section-heading" id="loose-heading"><span>{trip.days.length ? t('Other places','其他地点') : t('Places','沿途地点')}</span></h2>
            <ol className="stops stops--loose">
              {loose.map((stop, n) => (
                <StopItem key={stop.id} trip={trip} stop={stop} marker={n + 1} day={null} selected={stopId === stop.id} siblings={loose.map((s) => s.id)} hovered={hoverStopId === stop.id} onHover={onHoverStop} overnight={false} />
              ))}
            </ol>
          </section>
        )}
      </div>

      {gallery.length > 0 && (
        <section className="photos" aria-labelledby="photos-heading">
          <h2 className="section-heading" id="photos-heading">
            <span>{t("Photographs", '旅行照片')}</span>
            <span className="section-heading__aside mono">{gallery.length}</span>
          </h2>
          <PhotoWall photos={gallery} onOpen={(i) => setLightbox(trip.cover ? i + 1 : i)} />
        </section>
      )}

      {hidden.hasPrivatePhotos && privateShown && (
        <PrivatePhotos
          ref={privateSection}
          photos={privatePhotos}
          unlocked={hidden.unlocked}
          unlock={hidden.unlock}
          lock={hidden.lock}
          password={password}
          onOpen={(i) => setLightbox(shared.length + i)}
        />
      )}

      {lightboxPhotos.length > 0 && <Lightbox photos={lightboxPhotos} privateFrom={shared.length} index={lightbox} onIndex={setLightbox} title={trip.title} />}

      {(previous || next) && (
        <nav className="pager" aria-label={t('Other journeys', '其他旅行')}>
          {previous ? (
            <a href={href(previous.id)} className="pager__link" rel="prev">
              <span className="mono">{t("\u2190 Previous plate", '← 上一段旅行')}</span>
              <span className="pager__title">{previous.title}</span>
            </a>
          ) : <span />}
          {next && (
            <a href={href(next.id)} className="pager__link pager__link--next" rel="next">
              <span className="mono">{t("Next plate \u2192", '下一段旅行 →')}</span>
              <span className="pager__title">{next.title}</span>
            </a>
          )}
        </nav>
      )}
    </article>
  )
}

type StopProps = {
  trip: Trip
  stop: Stop
  marker: number
  day: number | null
  selected: boolean
  siblings: string[]
  hovered: boolean
  onHover: (id: string | null) => void
  overnight: boolean
}

/**
 * A stop on the day's line: its number on the blue thread, its name (the row's one link), a short
 * description and a picture. Selecting it opens the row with the full text, coordinates and neighbours.
 */
function StopItem({ trip, stop, marker, day, selected, siblings, hovered, onHover, overnight }: StopProps) {
  const position = siblings.indexOf(stop.id)
  const prev = position > 0 ? siblings[position - 1] : null
  const next = position < siblings.length - 1 ? siblings[position + 1] : null
  const name = (id: string) => trip.stops.find((s) => s.id === id)?.name ?? id
  const detailId = `stop-${stop.id}-detail`
  const order = trip.stops.indexOf(stop)
  const kind = order === 0 ? t('Start', '起点') : order === trip.stops.length - 1 ? t('Finish', '终点') : overnight ? t('Overnight', '过夜') : null

  return (
    <li className="stop" data-selected={selected || undefined} data-stop-selected={selected || undefined} data-hover={hovered || undefined}
      onPointerEnter={() => onHover(stop.id)}>
      <span className="stop__marker" aria-hidden="true">{marker}</span>
      <div className="stop__body">
        <h4 className="stop__name">
          <a
            className="stop__link"
            href={selected ? href(trip.id, day) : href(trip.id, day, stop.id)}
            aria-current={selected ? 'location' : undefined}
            aria-expanded={selected}
            aria-controls={selected ? detailId : undefined}
            onFocus={() => onHover(stop.id)}
            onBlur={() => onHover(null)}
          >
            {stop.name}
          </a>
          {kind && <span className="stop__kind" data-overnight={overnight || undefined}>{kind}</span>}
        </h4>
        {stop.description && !selected && <p className="stop__summary">{stop.description}</p>}
        {selected && (
          <div className="stop__detail" id={detailId}>
            {stop.photo && <StopPhoto stop={stop} />}
            {stop.description && <p className="stop__text">{stop.description}</p>}
            <p className="stop__coords mono">{coordinateLabel(stop.coordinates)}</p>
            {(prev || next) && (
              <nav className="stop__nav" aria-label={t('Neighbouring stops', '相邻停靠点')}>
                {prev ? <a href={href(trip.id, day, prev)}><span aria-hidden="true">←</span> {name(prev)}</a> : <span />}
                {next && <a href={href(trip.id, day, next)}>{name(next)} <span aria-hidden="true">→</span></a>}
              </nav>
            )}
          </div>
        )}
      </div>
      {/* Only a photograph earns a thumbnail; the map beside the list already shows where each stop is. */}
      {!selected && stop.photo && <Thumb src={stop.photo.src} />}
    </li>
  )
}

/** A small photograph; it removes itself if the file fails to load. */
function Thumb({ src }: { src: string }) {
  const [broken, setBroken] = useState(false)
  return broken ? null : <span className="stop__thumb" aria-hidden="true"><img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /></span>
}

/** The open stop's photograph with its credit beneath. */
function StopPhoto({ stop }: { stop: Stop }) {
  const [broken, setBroken] = useState(false)
  if (!stop.photo || broken) return null
  const ratio = photoRatio(stop.photo)
  return (
    <figure className="stop__photo" style={ratio ? { '--ratio': String(ratio) } as CSSProperties : undefined}>
      <img src={stop.photo.src} alt={stop.photo.alt} width={stop.photo.width} height={stop.photo.height} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      {stop.photo.caption && <figcaption>{stop.photo.caption}</figcaption>}
    </figure>
  )
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
