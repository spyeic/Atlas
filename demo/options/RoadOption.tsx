import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import { t } from '../../src/language'
import { distance } from '../../src/ui/format'
import { cameraPadding, declutter, reducedMotion } from './map-kit'
import { formatDuration, routePath } from './preview'
import { roadStyle } from './styles/roadtrip'
import { useMapLibre } from './useMapLibre'
import { MapFallback, type OptionProps } from './shared'

type Drive = { state: 'idle' | 'playing' | 'paused'; km: number; step: number }
const DRIVE_SECONDS = 36

function pinElement(label: string, index: number, overnight: boolean, onClick: () => void) {
  const wrap = document.createElement('div')
  wrap.className = 'road-pin-anchor'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'road-pin'
  button.setAttribute('aria-label', label)
  button.innerHTML = `<svg viewBox="0 0 30 40" width="30" height="40" aria-hidden="true"><path d="M15 39c-1-6-13-14-13-24a13 13 0 0 1 26 0c0 10-12 18-13 24z"/><circle cx="15" cy="15" r="8.5"/></svg><span>${index + 1}</span>${overnight ? '<i aria-hidden="true"></i>' : ''}`
  button.addEventListener('click', (event) => { event.stopPropagation(); onClick() })
  wrap.append(button)
  return wrap
}

export default function RoadOption({ preview, lang, bus }: OptionProps) {
  const style = useMemo(() => roadStyle({ lang, preview }), [lang, preview])
  const { container, handle, failed } = useMapLibre({ id: 'b', preview, style, bus })
  const path = useMemo(() => routePath(preview), [preview])
  const [legIndex, setLegIndex] = useState<number | null>(null)
  const [stopId, setStopId] = useState<string | null>(null)
  const [drive, setDrive] = useState<Drive>({ state: 'idle', km: 0, step: 0 })
  const pins = useRef<{ id: string; element: HTMLElement; marker: maplibregl.Marker }[]>([])
  const car = useRef<maplibregl.Marker | null>(null)
  const frame = useRef(0)
  const chinese = lang === 'zh-CN'
  const overnight = new Set(preview.days.map((d) => d.overnight?.id))

  // Teardrop pins are DOM buttons so they are reachable by keyboard; overlapping pins shrink to dots.
  useEffect(() => {
    if (!handle) return
    const { map } = handle
    const made = preview.stops.map((stop, index) => {
      const element = pinElement(`${index + 1}. ${stop.name}`, index, overnight.has(stop.id), () => {
        setStopId(stop.id)
        setLegIndex(null)
        handle.fit([stop.coordinates], { maxZoom: 11.5 })
      })
      const marker = new maplibregl.Marker({ element, anchor: 'bottom' }).setLngLat(stop.coordinates).addTo(map)
      return { id: stop.id, element, marker }
    })
    pins.current = made
    let pending = 0
    const tidy = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        const order = [...made].sort((a, b) => Number(b.element.dataset.active === 'true') - Number(a.element.dataset.active === 'true') || Number(overnight.has(b.id)) - Number(overnight.has(a.id)))
        declutter(order.map(({ element, marker }) => { const p = map.project(marker.getLngLat()); return { element, x: p.x, y: p.y } }), 2)
      })
    }
    map.on('move', tidy)
    tidy()
    return () => { cancelAnimationFrame(pending); map.off('move', tidy); for (const p of made) p.marker.remove(); pins.current = [] }
    // Pins are rebuilt when names change with the language; overnight derives from preview.
  }, [handle, preview])

  useEffect(() => {
    for (const pin of pins.current) pin.element.dataset.active = String(pin.id === stopId)
    if (!handle) return
    for (const leg of preview.legs) handle.map.setFeatureState({ source: 'route', id: leg.index }, { dim: legIndex !== null && leg.index !== legIndex })
  }, [handle, stopId, legIndex, preview, lang])

  // Drive playback: a marker travels the route, the travelled part is overlaid and the camera follows north-up.
  useEffect(() => {
    if (!handle || drive.state !== 'playing') return
    const { map } = handle
    if (!car.current) {
      const element = document.createElement('div')
      element.className = 'road-car'
      element.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 16v2.5M19 16v2.5M4 12l2-5h12l2 5M4 12h16v4H4zM7.5 14h.01M16.5 14h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      car.current = new maplibregl.Marker({ element }).setLngLat(path.points[0]).addTo(map)
    }
    let last = performance.now()
    let km = drive.km
    const pause = () => setDrive((d) => ({ ...d, state: 'paused', km }))
    map.getCanvas().addEventListener('pointerdown', pause, { once: true })
    const tick = (now: number) => {
      km = Math.min(path.total, km + ((now - last) / 1000) * (path.total / DRIVE_SECONDS))
      last = now
      const { point } = path.at(km)
      car.current?.setLngLat(point)
      ;(map.getSource('progress') as GeoJSONSource | undefined)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path.slice(km) } })
      const box = map.getContainer()
      map.jumpTo({ center: point, zoom: 9.4, pitch: 38, bearing: 0, padding: cameraPadding(box.clientWidth, box.clientHeight) })
      let leg = 0
      for (const [i, start] of path.legStarts.entries()) if (start <= km) leg = i
      setDrive((d) => (d.state === 'playing' ? { ...d, km, step: leg } : d))
      if (km >= path.total) { setDrive({ state: 'idle', km: 0, step: 0 }); handle.reset(); return }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame((now) => { last = now; tick(now) })
    return () => { cancelAnimationFrame(frame.current); map.getCanvas().removeEventListener('pointerdown', pause) }
  }, [handle, drive.state])

  useEffect(() => {
    if (drive.state !== 'idle' || !handle) return
    car.current?.remove()
    car.current = null
    ;(handle.map.getSource('progress') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] })
  }, [drive.state, handle])

  function focusLeg(index: number) {
    setLegIndex(index)
    setStopId(null)
    handle?.fit(preview.legs[index].coordinates, { maxZoom: 11 })
  }

  function startDrive() {
    setStopId(null)
    setLegIndex(null)
    if (reducedMotion()) { setDrive({ state: 'paused', km: 0, step: 0 }); focusLeg(0); return }
    setDrive((d) => ({ state: 'playing', km: d.state === 'paused' ? d.km : 0, step: d.step }))
  }
  function stepDrive(delta: number) {
    const step = Math.min(preview.legs.length - 1, Math.max(0, drive.step + delta))
    setDrive({ state: 'paused', km: path.legStarts[step] ?? 0, step })
    focusLeg(step)
  }
  function stopDrive() {
    setDrive({ state: 'idle', km: 0, step: 0 })
    setLegIndex(null)
    handle?.reset()
  }

  const current = preview.legs[drive.step]
  const duration = (m?: number) => formatDuration(m, chinese)
  return <div className="opt opt-road">
    <div className="opt-map" ref={container} role="region" aria-label={t('Option B map. Drag to pan, scroll or use plus and minus to zoom.', '方案 B 地图。拖动平移，滚轮或加减键缩放。')} />
    {failed && <MapFallback />}
    <section className="road-rail" aria-label={t('Itinerary', '行程')}>
      <header className="road-head">
        <p className="road-kicker">{t('Road trip', '公路行程')} · {preview.trip.region}</p>
        <h3>{preview.trip.title}</h3>
        <dl className="road-stats">
          <div><dt>{t('Distance', '里程')}</dt><dd>{distance(preview.distanceKm)}</dd></div>
          {preview.durationMin !== undefined && <div><dt>{t('Driving', '驾驶')}</dt><dd>{duration(preview.durationMin)}</dd></div>}
          <div className="road-stat-stops"><dt>{t('Stops', '停靠')}</dt><dd>{preview.stops.length}</dd></div>
        </dl>
        {drive.state === 'idle'
          ? <button type="button" className="road-play" onClick={startDrive}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>{reducedMotion() ? t('Step through the drive', '逐段查看行程') : t('Play the drive', '播放沿途行程')}</button>
          : <div className="road-drive" role="group" aria-label={t('Drive playback', '行程播放')}>
            {reducedMotion() || drive.state === 'paused'
              ? <><button type="button" onClick={() => stepDrive(-1)} disabled={drive.step === 0}>{t('Previous leg', '上一段')}</button>
                {!reducedMotion() && <button type="button" className="road-play" onClick={startDrive}>{t('Resume', '继续')}</button>}
                <button type="button" onClick={() => stepDrive(1)} disabled={drive.step >= preview.legs.length - 1}>{t('Next leg', '下一段')}</button></>
              : <button type="button" className="road-play" onClick={() => setDrive((d) => ({ ...d, state: 'paused' }))}>{t('Pause', '暂停')}</button>}
            <button type="button" onClick={stopDrive}>{t('End', '结束')}</button>
          </div>}
      </header>
      <ol className="road-timeline">
        {preview.days.map((d) => <li key={d.index} className="road-day">
          <h4><span>{t(`Day ${d.index + 1}`, `第 ${d.index + 1} 天`)}</span>{d.title}</h4>
          <p className="road-day-meta">{[distance(d.distanceKm), duration(d.durationMin)].filter(Boolean).join(' · ')}</p>
          <ol>
            {d.stops.map((s) => {
              const index = preview.stops.indexOf(s)
              const leg = preview.legs.find((l) => l.to.id === s.id)
              return <li key={s.id}>
                {leg && <button type="button" className="road-leg" aria-pressed={legIndex === leg.index} onClick={() => focusLeg(leg.index)}
                  data-current={drive.state !== 'idle' && drive.step === leg.index}>
                  <span>{distance(leg.distanceKm)}</span>{leg.durationMin !== undefined && <span>{duration(leg.durationMin)}</span>}
                  <span className="sr-only">{t(`from ${leg.from.name} to ${leg.to.name}`, `${leg.from.name}至${leg.to.name}`)}</span>
                </button>}
                <button type="button" className="road-stop" aria-pressed={stopId === s.id} onClick={() => { setStopId(s.id); setLegIndex(null); handle?.fit([s.coordinates], { maxZoom: 11.5 }) }}>
                  <span className="road-stop-num" aria-hidden="true"><span>{index + 1}</span></span>
                  <span className="road-stop-name">{s.name}</span>
                  {overnight.has(s.id) && <span className="road-night">{t('Overnight', '过夜')}</span>}
                </button>
              </li>
            })}
          </ol>
        </li>)}
      </ol>
    </section>
    {drive.state !== 'idle' && current && <p className="road-hud" role="status">
      <strong>{t(`Day ${current.day + 1}`, `第 ${current.day + 1} 天`)}</strong> {current.from.name} → {current.to.name}
      <span>{distance(drive.km)} / {distance(path.total)}</span>
    </p>}
    <div className="road-zoom" role="group" aria-label={t('Zoom', '缩放')}>
      <button type="button" onClick={() => handle?.map.zoomIn({ animate: !reducedMotion() })} aria-label={t('Zoom in', '放大')}>+</button>
      <button type="button" onClick={() => handle?.map.zoomOut({ animate: !reducedMotion() })} aria-label={t('Zoom out', '缩小')}>−</button>
      <button type="button" onClick={() => { setStopId(null); setLegIndex(null); handle?.reset() }} aria-label={t('Show whole route', '显示全程')}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
      </button>
    </div>
  </div>
}
