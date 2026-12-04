import { useEffect, useId, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { ExpressionSpecification } from 'maplibre-gl'
import { t } from '../../src/language'
import { distance } from '../../src/ui/format'
import { reducedMotion } from './map-kit'
import { formatDuration } from './preview'
import { clarityStyle } from './styles/clarity'
import { useMapLibre } from './useMapLibre'
import { MapFallback, type OptionProps } from './shared'

export default function ClarityOption({ preview, lang, bus }: OptionProps) {
  const style = useMemo(() => clarityStyle({ lang, preview }), [lang, preview])
  const { container, handle, failed } = useMapLibre({ id: 'a', preview, style, bus })
  const [day, setDay] = useState<number | null>(null)
  const [stopId, setStopId] = useState<string | null>(null)
  const [threeD, setThreeD] = useState(false)
  const [bearing, setBearing] = useState(0)
  const group = useId()
  const popup = useRef<maplibregl.Popup | null>(null)
  const chinese = lang === 'zh-CN'
  const stop = preview.stops.find((s) => s.id === stopId)
  const visibleStops = day === null ? preview.stops : preview.days[day]?.stops ?? preview.stops

  // GL waypoints: click to select, pointer cursor on hover.
  useEffect(() => {
    if (!handle) return
    const { map } = handle
    const click = (e: maplibregl.MapLayerMouseEvent) => { const id = e.features?.[0]?.properties?.id; if (typeof id === 'string') setStopId(id) }
    const enter = () => { map.getCanvas().style.cursor = 'pointer' }
    const leave = () => { map.getCanvas().style.cursor = '' }
    const rotate = () => setBearing(map.getBearing())
    map.on('click', 'stop-dot', click)
    map.on('mouseenter', 'stop-dot', enter)
    map.on('mouseleave', 'stop-dot', leave)
    map.on('rotate', rotate)
    return () => { map.off('click', 'stop-dot', click); map.off('mouseenter', 'stop-dot', enter); map.off('mouseleave', 'stop-dot', leave); map.off('rotate', rotate) }
  }, [handle])

  // Day emphasis: the chosen day stays at full strength while the rest of the route recedes.
  useEffect(() => {
    if (!handle) return
    const { map } = handle
    const strength = (on: number, off: number): ExpressionSpecification | number => day === null ? on : ['case', ['==', ['get', 'day'], day], on, off]
    map.setPaintProperty('route-line', 'line-opacity', strength(1, .38))
    map.setPaintProperty('route-casing', 'line-opacity', strength(1, .25))
    map.setPaintProperty('route-halo', 'line-opacity', strength(.92, .5))
    for (const [index, s] of preview.stops.entries()) {
      map.setFeatureState({ source: 'stops', id: index }, { selected: s.id === stopId, dim: day !== null && !preview.days[day]?.stops.includes(s) })
    }
  }, [handle, day, stopId, preview, lang])

  // Selecting a stop flies to it and opens a place callout; deselecting closes it.
  useEffect(() => {
    popup.current?.remove()
    popup.current = null
    if (!handle || !stop) return
    const { map } = handle
    const node = document.createElement('div')
    node.className = 'clarity-callout-body'
    const title = document.createElement('strong')
    title.textContent = stop.name
    const where = document.createElement('span')
    const index = preview.stops.indexOf(stop)
    const dayIndex = preview.days.findIndex((d) => d.stops.includes(stop))
    where.textContent = t(`Stop ${index + 1} · Day ${dayIndex + 1}`, `第 ${index + 1} 站 · 第 ${dayIndex + 1} 天`)
    node.append(title, where)
    if (stop.description) { const p = document.createElement('p'); p.textContent = stop.description; node.append(p) }
    popup.current = new maplibregl.Popup({ className: 'clarity-callout', closeButton: false, closeOnClick: true, offset: 20, maxWidth: '260px', focusAfterOpen: false })
      .setLngLat(stop.coordinates).setDOMContent(node).addTo(map)
    popup.current.on('close', () => setStopId((current) => (current === stop.id ? null : current)))
    const target = { center: stop.coordinates, zoom: Math.max(map.getZoom(), threeD ? 12 : 11), pitch: threeD ? 62 : map.getPitch(), bearing: map.getBearing() }
    if (reducedMotion()) map.jumpTo(target)
    else map.flyTo({ ...target, duration: 1400, essential: false })
    // Camera follows selection only; threeD is read at the moment of selection.
  }, [handle, stop, preview])

  function chooseDay(next: number | null) {
    setDay(next)
    setStopId(null)
    if (!handle) return
    if (next === null) handle.reset()
    else handle.fit(preview.days[next].legs.flatMap((leg) => leg.coordinates).concat(preview.days[next].stops.map((s) => s.coordinates)))
  }

  function toggle3D() {
    if (!handle) return
    const { map } = handle
    const on = !threeD
    setThreeD(on)
    if (on) map.setTerrain({ source: 'terrain', exaggeration: 1.5 })
    else map.setTerrain(null)
    const camera = { pitch: on ? 62 : 0, bearing: on ? (map.getBearing() || -22) : 0 }
    if (reducedMotion()) map.jumpTo(camera)
    else map.easeTo({ ...camera, duration: 1000 })
  }

  const zoom = (delta: number) => handle && (reducedMotion() ? handle.map.setZoom(handle.map.getZoom() + delta) : handle.map.zoomTo(handle.map.getZoom() + delta, { duration: 300 }))
  const legTo = (id: string) => preview.legs.find((leg) => leg.to.id === id)

  return <div className="opt opt-clarity">
    <div className="opt-map" ref={container} role="region" aria-label={t('Option A map. Drag to pan, scroll or use plus and minus to zoom.', '方案 A 地图。拖动平移，滚轮或加减键缩放。')} />
    {failed && <MapFallback />}
    <section className="clarity-card" aria-label={t('Route card', '路线卡片')}>
      <span className="clarity-grabber" aria-hidden="true" />
      <p className="clarity-kicker">{t('Road trip · 3 days', '自驾路线 · 3 天')}</p>
      <h3>{preview.trip.title}</h3>
      <p className="clarity-meta">
        {[distance(preview.distanceKm), formatDuration(preview.durationMin, chinese) && t('about ', '约 ') + formatDuration(preview.durationMin, chinese), t(`${preview.stops.length} stops`, `${preview.stops.length} 站`)].filter(Boolean).join(' · ')}
      </p>
      <fieldset className="clarity-seg">
        <legend className="sr-only">{t('Show day', '显示天数')}</legend>
        {[null, ...preview.days.map((d) => d.index)].map((value) => (
          <label key={String(value)}>
            <input type="radio" name={group} checked={day === value} onChange={() => chooseDay(value)} />
            <span>{value === null ? t('All', '全程') : t(`Day ${value + 1}`, `第${value + 1}天`)}</span>
          </label>
        ))}
      </fieldset>
      <ol className="clarity-stops">
        {visibleStops.map((s) => {
          const index = preview.stops.indexOf(s)
          const leg = legTo(s.id)
          return <li key={s.id}>
            <button type="button" aria-pressed={s.id === stopId} onClick={() => setStopId(s.id === stopId ? null : s.id)}
              data-kind={index === 0 ? 'start' : index === preview.stops.length - 1 ? 'end' : 'via'}>
              <span className="clarity-num" aria-hidden="true">{index + 1}</span>
              <span className="clarity-name">{s.name}</span>
              <span className="clarity-leg">{leg ? '+' + distance(leg.distanceKm) : t('Start', '起点')}</span>
            </button>
          </li>
        })}
      </ol>
    </section>
    <div className="clarity-tools" role="group" aria-label={t('Map view', '地图视图')}>
      <button type="button" aria-pressed={threeD} onClick={toggle3D} title={t('Toggle 3D terrain', '切换 3D 地形')}>{threeD ? '2D' : '3D'}</button>
      <button type="button" onClick={() => handle && (reducedMotion() ? handle.map.jumpTo({ bearing: 0 }) : handle.map.easeTo({ bearing: 0, duration: 500 }))} aria-label={t('Reset north', '指北')} title={t('Reset north', '指北')}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style={{ rotate: `${-bearing}deg` }}><path d="M12 3l3.6 9H8.4z" fill="#f0453a" /><path d="M12 21l-3.6-9h7.2z" fill="#9aa1aa" /></svg>
      </button>
      <button type="button" onClick={() => { setDay(null); setStopId(null); if (threeD) toggle3D(); handle?.reset() }} aria-label={t('Show whole route', '显示全程')} title={t('Show whole route', '显示全程')}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
      </button>
    </div>
    <div className="clarity-zoom" role="group" aria-label={t('Zoom', '缩放')}>
      <button type="button" onClick={() => zoom(1)} aria-label={t('Zoom in', '放大')}>+</button>
      <button type="button" onClick={() => zoom(-1)} aria-label={t('Zoom out', '缩小')}>−</button>
    </div>
  </div>
}
