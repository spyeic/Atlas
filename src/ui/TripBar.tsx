import { t } from '../language'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Trip } from '../contract'
import { dayDate, plural } from './format'
import { href } from './route'

type Props = { trip: Trip; day: number | null }

const dayLabel = (day: number | null) => (day === null ? t('All', '全程') : t(`Day ${day + 1}`, `第 ${day + 1} 天`))

/**
 * The journey bar under the lede: it sticks while the itinerary scrolls, and once stuck it also carries
 * the way back to the index. The day chips show while every day fits on one row beside that link;
 * longer journeys get a compact switch instead, with steps and a list of every day.
 */
export default function TripBar({ trip, day }: Props) {
  const [bar, setBar] = useState<HTMLDivElement | null>(null)
  useStuckFallback(bar)
  useChipsFit(bar)

  return (
    <div className="tripbar" ref={setBar}>
      {/* Shown only while the bar is stuck, once the crumbs' link has scrolled away. */}
      <a href={href(null)} className="tripbar__back">
        <span className="tripbar__back-label"><span aria-hidden="true">←</span> {t('Index', '目录')}</span>
      </a>
      <nav className="daystrip" aria-label={t('Days of this journey', '选择旅行日期')}>
        <div className="daystrip__chips">
          <ol>
            {[null, ...trip.days.map((_, i) => i)].map((i) => (
              <li key={i ?? 'all'}>
                <a href={href(trip.id, i)} aria-current={day === i ? 'page' : undefined} title={i === null ? undefined : trip.days[i].title}>
                  {dayLabel(i)}
                </a>
              </li>
            ))}
          </ol>
        </div>
        <DaySwitch trip={trip} day={day} />
      </nav>
    </div>
  )
}

/** Previous and next steps around a button that lists every day; the list closes like a popover would. */
function DaySwitch({ trip, day }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  // Steps walk the same sequence as the chips: the whole route, then each day in turn.
  const sequence = [null, ...trip.days.map((_, i) => i)]
  const position = day === null ? 0 : day + 1

  useEffect(() => {
    if (!open) return
    root.current?.querySelector('.dayswitch__panel')?.scrollIntoView({ block: 'nearest' })
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    // On the document, not the switch: Safari leaves focus on the page when the toggle is clicked.
    // Handled before the page's own Escape, which would otherwise also step out of the selected day.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = () => setOpen(false)

  return (
    <div
      className="dayswitch"
      ref={root}
      onBlur={(event) => {
        // Safari does not focus links and buttons on click, so only a focus move that lands outside closes the list.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
      }}
    >
      <Step trip={trip} to={position > 0 ? sequence[position - 1] : undefined} direction="previous" onStep={close} />
      <button ref={toggle} type="button" className="dayswitch__toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        <span className="dayswitch__current">{dayLabel(day)}</span>
        <span className="dayswitch__title">{day === null ? plural(trip.days.length, 'day') : trip.days[day].title}</span>
        <svg className="dayswitch__chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {/* Right after its toggle, so Tab moves from the toggle into the open list. */}
      <div className="dayswitch__panel" id={panelId} hidden={!open}>
        <ol>
          {sequence.map((i) => {
            const date = i === null ? null : dayDate(trip, i)
            return (
              <li key={i ?? 'all'}>
                <a href={href(trip.id, i)} aria-current={day === i ? 'page' : undefined} onClick={close}>
                  <span className="dayswitch__num">
                    {dayLabel(i)}
                    {date && <span className="dayswitch__date">{date}</span>}
                  </span>
                  <span className="dayswitch__name" data-summary={i === null || undefined}>
                    {i === null
                      ? `${plural(trip.days.length, 'day')}${t(', ', '，')}${plural(trip.stops.length, 'stop')}`
                      : trip.days[i].title}
                  </span>
                </a>
              </li>
            )
          })}
        </ol>
      </div>
      <Step trip={trip} to={position < sequence.length - 1 ? sequence[position + 1] : undefined} direction="next" onStep={close} />
    </div>
  )
}

type StepProps = { trip: Trip; to: number | null | undefined; direction: 'previous' | 'next'; onStep: () => void }

/** One step back or forward; at either end it stays in place, dimmed, so the switch does not shift. */
function Step({ trip, to, direction, onStep }: StepProps) {
  const glyph = (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={direction === 'previous' ? 'M10 3.5 5.5 8l4.5 4.5' : 'm6 3.5 4.5 4.5L6 12.5'} />
    </svg>
  )
  if (to === undefined) return <span className="dayswitch__step" data-disabled aria-hidden="true">{glyph}</span>
  const target = dayLabel(to)
  const label = direction === 'previous' ? t(`Previous: ${target}`, `上一项：${target}`) : t(`Next: ${target}`, `下一项：${target}`)
  return <a className="dayswitch__step" href={href(trip.id, to)} aria-label={label} title={label} onClick={onStep}>{glyph}</a>
}

/**
 * Marks the bar compact when the chips and the back link do not fit side by side. The chips keep their
 * natural width in either mode (CSS lays them out hidden in compact mode), so the measurement never
 * depends on the result and cannot oscillate. Runs before paint, so the wrong mode never shows.
 */
function useChipsFit(bar: HTMLElement | null) {
  useLayoutEffect(() => {
    const chips = bar?.querySelector<HTMLElement>('.daystrip__chips > ol')
    const back = bar?.querySelector<HTMLElement>('.tripbar__back-label')
    if (!bar || !chips || !back) return
    const measure = () => {
      const style = getComputedStyle(bar)
      const room = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const needed = back.getBoundingClientRect().width + chips.getBoundingClientRect().width
      bar.toggleAttribute('data-compact', needed > room + 0.5)
    }
    measure()
    // Width changes of the sheet, a language change and font loading all resize one of these.
    const observer = new ResizeObserver(measure)
    for (const element of [bar, chips, back]) observer.observe(element)
    return () => observer.disconnect()
  }, [bar])
}

/**
 * The bar reveals its link back to the index while it is stuck. Browsers with scroll-state container
 * queries do that in CSS; elsewhere this marks the bar with `data-stuck` from its position.
 */
function useStuckFallback(bar: HTMLElement | null) {
  useEffect(() => {
    if (!bar || CSS.supports('container-type', 'scroll-state')) return
    let frame = 0
    const measure = () => {
      frame = 0
      const inset = parseFloat(getComputedStyle(bar).top) || 0
      bar.toggleAttribute('data-stuck', bar.getBoundingClientRect().top <= inset + 0.5)
    }
    const schedule = () => { frame ||= requestAnimationFrame(measure) }
    measure()
    addEventListener('scroll', schedule, { passive: true })
    addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', schedule)
      removeEventListener('resize', schedule)
    }
  }, [bar])
}
