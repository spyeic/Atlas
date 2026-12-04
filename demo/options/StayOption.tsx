import { useEffect, useId, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { t } from '../../src/language'
import { distance } from '../../src/ui/format'
import { declutter, reducedMotion } from './map-kit'
import { stayStyle } from './styles/stay'
import { useMapLibre } from './useMapLibre'
import { MapFallback, RouteThumb, type OptionProps } from './shared'

const MOON = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10.5 1.6A6.5 6.5 0 1 0 14.4 10 5.3 5.3 0 0 1 10.5 1.6z" fill="currentColor"/></svg>'

/** "9月14日至16日" / "Sep 14 – 16": the year is noise in a compact search pill. */
function shortDates(start: string | undefined, end: string | undefined, lang: string) {
  if (!start) return null
  const format = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-CN', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const date = (text: string) => new Date(text + 'T00:00:00Z')
  try { return end ? format.formatRange(date(start), date(end)) : format.format(date(start)) } catch { return format.format(date(start)) }
}

export default function StayOption({ preview, lang, bus }: OptionProps) {
  const style = useMemo(() => stayStyle({ lang, preview }), [lang, preview])
  const { container, handle, failed } = useMapLibre({ id: 'c', preview, style, bus })
  const [day, setDay] = useState<number | null>(null)
  const [stopId, setStopId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const track = useRef<HTMLDivElement>(null)
  const pills = useRef<{ id: string; element: HTMLElement; marker: maplibregl.Marker }[]>([])
  const group = useId()
  const overnight = useMemo(() => new Set(preview.days.map((d) => d.overnight?.id).filter(Boolean)), [preview])
  const cards = day === null ? preview.stops : preview.days[day].stops
  const dayOf = (id: string) => preview.days.findIndex((d) => d.stops.some((s) => s.id === id))

  function scrollToCard(id: string) {
    const list = track.current
    const card = list?.querySelector<HTMLElement>(`[data-stop="${id}"]`)
    if (!list || !card) return
    const vertical = list.scrollHeight > list.clientHeight + 4 && list.scrollWidth <= list.clientWidth + 4
    const behavior = reducedMotion() ? 'instant' : 'smooth'
    if (vertical) list.scrollTo({ top: card.offsetTop - list.offsetTop - 8, behavior })
    else list.scrollTo({ left: card.offsetLeft - list.offsetLeft - (list.clientWidth - card.offsetWidth) / 2, behavior })
  }

  // Place pills: DOM markers styled like listing tags. Lower-priority pills collapse to dots when they collide.
  useEffect(() => {
    if (!handle) return
    const { map } = handle
    const made = preview.stops.map((stop, index) => {
      const element = document.createElement('div')
      element.className = 'stay-pill-anchor'
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'stay-pill'
      button.innerHTML = (overnight.has(stop.id) ? MOON : '') + '<span></span>'
      button.querySelector('span')!.textContent = stop.name
      button.setAttribute('aria-label', `${index + 1}. ${stop.name}`)
      button.addEventListener('click', (e) => { e.stopPropagation(); setStopId(stop.id); scrollToCard(stop.id) })
      button.addEventListener('pointerenter', () => setHoverId(stop.id))
      button.addEventListener('pointerleave', () => setHoverId(null))
      element.append(button)
      const marker = new maplibregl.Marker({ element, anchor: 'bottom', offset: [0, -2] }).setLngLat(stop.coordinates).addTo(map)
      return { id: stop.id, element, marker }
    })
    pills.current = made
    let pending = 0
    const tidy = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        const rank = (p: { id: string; element: HTMLElement }) => (p.element.dataset.active === 'true' ? 4 : 0) + (p.element.dataset.dim === 'true' ? -2 : 0) + (overnight.has(p.id) ? 1 : 0) + (p.id === preview.stops[0]?.id || p.id === preview.stops.at(-1)?.id ? 2 : 0)
        const order = [...made].sort((a, b) => rank(b) - rank(a))
        declutter(order.map(({ element, marker }) => { const p = map.project(marker.getLngLat()); return { element, x: p.x, y: p.y } }), 3)
      })
    }
    map.on('move', tidy)
    tidy()
    return () => { cancelAnimationFrame(pending); map.off('move', tidy); for (const p of made) p.marker.remove(); pills.current = [] }
  }, [handle, preview, overnight])

  useEffect(() => {
    for (const pill of pills.current) {
      pill.element.dataset.active = String(pill.id === stopId)
      pill.element.dataset.hover = String(pill.id === hoverId)
      pill.element.dataset.dim = String(day !== null && dayOf(pill.id) !== day)
      pill.element.style.zIndex = pill.id === stopId ? '3' : pill.id === hoverId ? '2' : ''
    }
    handle?.map.fire('move')
    if (!handle) return
    const focusDay = stopId ? dayOf(stopId) : hoverId ? dayOf(hoverId) : day
    for (const leg of preview.legs) handle.map.setFeatureState({ source: 'route', id: leg.index }, { selected: focusDay === null || leg.day === focusDay })
    // dayOf only reads preview.
  }, [handle, stopId, hoverId, day, preview, lang])

  function chooseDay(next: number | null) {
    setDay(next)
    setStopId(null)
    track.current?.scrollTo({ left: 0, top: 0 })
    if (!handle) return
    if (next === null) handle.reset()
    else handle.fit(preview.days[next].legs.flatMap((l) => l.coordinates).concat(preview.days[next].stops.map((s) => s.coordinates)))
  }
  function openStop(id: string) {
    setStopId(id)
    const stop = preview.stops.find((s) => s.id === id)
    if (stop) handle?.fit([stop.coordinates], { maxZoom: 11 })
  }

  // Carousel: previous/next move one card; once scrolling settles the centred card is highlighted on
  // the map and announced. scrollend is used where supported, with a debounced scroll fallback.
  const settled = useRef(() => {})
  settled.current = () => {
    const list = track.current
    if (!list || list.scrollWidth <= list.clientWidth + 4) return
    const items = [...list.querySelectorAll<HTMLElement>('[data-stop]')]
    const centre = (item: HTMLElement) => Math.abs(item.offsetLeft - list.offsetLeft + item.offsetWidth / 2 - list.scrollLeft - list.clientWidth / 2)
    let index = 0
    for (const [i, item] of items.entries()) if (centre(item) < centre(items[index])) index = i
    setHoverId(items[index]?.dataset.stop ?? null)
    setStatus(t(`Card ${index + 1} of ${items.length}`, `第 ${index + 1} 张，共 ${items.length} 张`))
  }
  useEffect(() => {
    const list = track.current
    if (!list) return
    let timer = 0
    const done = () => settled.current()
    const debounced = () => { clearTimeout(timer); timer = window.setTimeout(done, 150) }
    const native = 'onscrollend' in window
    list.addEventListener(native ? 'scrollend' : 'scroll', native ? done : debounced, { passive: true })
    return () => { clearTimeout(timer); list.removeEventListener(native ? 'scrollend' : 'scroll', native ? done : debounced) }
  }, [])
  function page(delta: number) {
    const list = track.current
    const first = list?.querySelector<HTMLElement>('[data-stop]')
    if (!list || !first) return
    list.scrollBy({ left: delta * (first.offsetWidth + 10), behavior: reducedMotion() ? 'instant' : 'smooth' })
  }

  const dates = shortDates(preview.trip.startDate, preview.trip.endDate, lang)
  return <div className="opt opt-stay">
    <div className="opt-map" ref={container} role="region" aria-label={t('Option C map. Drag to pan, scroll or use plus and minus to zoom.', '方案 C 地图。拖动平移，滚轮或加减键缩放。')} />
    {failed && <MapFallback />}
    <div className="stay-top">
      <p className="stay-search"><strong>{preview.trip.title}</strong><span>{dates}</span><span>{t(`${preview.stops.length} places`, `${preview.stops.length} 个地点`)}</span></p>
      <fieldset className="stay-chips">
        <legend className="sr-only">{t('Filter by day', '按天筛选')}</legend>
        {[null, ...preview.days.map((d) => d.index)].map((value) => <label key={String(value)}>
          <input type="radio" name={group} checked={day === value} onChange={() => chooseDay(value)} />
          <span>{value === null ? t('All days', '全部') : t(`Day ${value + 1}`, `第${value + 1}天`)}</span>
        </label>)}
      </fieldset>
    </div>
    <section className="stay-cards" aria-roledescription={t('carousel', '轮播')} aria-label={t('Places on this trip', '本次旅程的地点')}>
      <div className="stay-nav">
        <button type="button" onClick={() => page(-1)} aria-label={t('Previous card', '上一张')}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        <button type="button" onClick={() => page(1)} aria-label={t('Next card', '下一张')}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      </div>
      <div ref={track} className="stay-track" tabIndex={0} role="group" aria-label={t('Place cards', '地点卡片')}>
        {cards.map((s, i) => {
          const index = preview.stops.indexOf(s)
          const leg = preview.legs.find((l) => l.to.id === s.id)
          const d = dayOf(s.id)
          return <div key={s.id} data-stop={s.id} role="group" aria-roledescription={t('slide', '卡片')} aria-label={`${i + 1} / ${cards.length}`}
            onPointerEnter={() => setHoverId(s.id)} onPointerLeave={() => setHoverId(null)}>
            <button type="button" className="stay-card" aria-pressed={stopId === s.id} onClick={() => openStop(s.id)} onFocus={() => setHoverId(s.id)} onBlur={() => setHoverId(null)}>
              {s.photo ? <img src={s.photo.src} alt="" loading="lazy" decoding="async" /> : <RouteThumb preview={preview} stopId={s.id} />}
              <span className="stay-card-text">
                <span className="stay-card-kicker">{t(`Day ${d + 1}`, `第 ${d + 1} 天`)} · {index === 0 ? t('Start', '起点') : index === preview.stops.length - 1 ? t('Finish', '终点') : overnight.has(s.id) ? t('Overnight', '过夜') : t(`Stop ${index + 1}`, `第 ${index + 1} 站`)}</span>
                <strong>{s.name}</strong>
                {s.description && <span className="stay-card-desc">{s.description}</span>}
                <span className="stay-card-meta">{leg ? t(`${distance(leg.distanceKm)} from ${leg.from.name}`, `距${leg.from.name} ${distance(leg.distanceKm)}`) : t('Trip begins here', '旅程从这里开始')}</span>
              </span>
            </button>
          </div>
        })}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
    </section>
    <div className="stay-zoom" role="group" aria-label={t('Zoom', '缩放')}>
      <button type="button" onClick={() => handle?.map.zoomIn({ animate: !reducedMotion() })} aria-label={t('Zoom in', '放大')}>+</button>
      <button type="button" onClick={() => handle?.map.zoomOut({ animate: !reducedMotion() })} aria-label={t('Zoom out', '缩小')}>−</button>
    </div>
  </div>
}
