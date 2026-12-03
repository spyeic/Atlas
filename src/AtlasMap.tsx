import { t } from './language'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { MapProps, Trip } from './contract'
import { brand } from './brand'
import { CLARITY } from './map/clarity-basemap'
import { addBasemap } from './map/basemap'
import { allCoordinates, longitudeCenter, projectPoint, projectSegment } from './map/geometry'
import './map/map.css'

type RouteInk = { trip: Trip; line: L.Polyline; halo: L.Polyline; badge?: HTMLButtonElement }
const animate = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
const text = (value: string) => Object.assign(document.createElement('span'), {textContent:value})

function routeStyle(ink: RouteInk, focus: string | null, hover: string | null) {
  const active = focus ?? hover
  const strong = ink.trip.id === active
  const dim = !!active && !strong
  const background = !!focus && !strong
  ink.line.setStyle({weight:strong ? 3.2 : 2.4, opacity:background ? .10 : dim ? .32 : 1})
  ink.halo.setStyle({weight:strong ? 5.2 : 4.2, opacity:background ? 0 : dim ? .32 : .91})
  if (ink.badge) ink.badge.dataset.dim = String(dim)
}

type Choice = { title: string; color: string; select: () => void }
function choose(map: L.Map, where: L.LatLng, choices: Choice[]) {
  if (!choices.length) return
  if (choices.length === 1) { choices[0].select(); return }
  const wrapper = document.createElement('div')
  wrapper.className = 'atlas-choices'
  const heading = text(t('Choose a location', '选择地点'))
  wrapper.append(heading)
  for (const choice of choices) {
    const button = document.createElement('button')
    button.type = 'button'
    button.style.setProperty('--route',choice.color)
    button.textContent = choice.title
    button.onclick = () => { map.closePopup(); choice.select() }
    wrapper.append(button)
  }
  L.popup({className:'atlas-popup'}).setLatLng(where).setContent(wrapper).openOn(map)
  wrapper.querySelector('button')?.focus({preventScroll:true})
}

export default function AtlasMap(props: MapProps & { onReady?: () => void }) {
  const {trips, tripId, dayIndex, stopId, hoverId} = props
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const inkRef = useRef<RouteInk[]>([])
  const current = useRef(props)
  const fitRef = useRef<(motion: boolean) => void>(() => {})
  const [error,setError] = useState('')
  const [zoom,setZoom] = useState(5)
  useEffect(() => {current.current = props},[props])

  const trip = trips.find(t => t.id === tripId)
  const day = dayIndex != null ? trip?.days[dayIndex] : undefined
  const stop = trip?.stops.find(s => s.id === stopId)
  const positions = useMemo(() => {
    if (stop) return [stop.coordinates]
    if (day && trip) {
      const points = [...(day.segments?.flat() ?? []), ...trip.stops.filter(s=>day.stopIds.includes(s.id)).map(s=>s.coordinates)]
      if (points.length) return points
    }
    return (trip ? [trip] : trips).flatMap(allCoordinates)
  }, [stop,day,trip,trips])
  const center = useMemo(()=>longitudeCenter(positions),[positions])

  useEffect(() => {
    if (!container.current) return
    let map: L.Map
    try {
      map = L.map(container.current,{
        zoomControl:false, trackResize:false, minZoom:0, maxZoom:18, zoomSnap:.125, zoomDelta:1,
        preferCanvas:true, scrollWheelZoom:true, attributionControl:true,
        zoomAnimation:animate(), fadeAnimation:animate(), markerZoomAnimation:animate(),
      }).setView([40,-117],5)
    } catch {
      current.current.onReady?.()
      setError('The interactive map could not open. Use the journey index to explore the routes.')
      return
    }
    mapRef.current = map
    map.attributionControl.setPrefix(false)
    const release = addBasemap(map,()=>setError('Some basemap detail could not load.'), () => current.current.onReady?.())
    L.control.scale({imperial:brand.units==='mi',metric:brand.units==='km',maxWidth:85,position:'bottomleft'}).addTo(map)
    const element = container.current
    const interrupt = () => map.stop()
    element.addEventListener('pointerdown',interrupt,{passive:true})
    map.on('zoomend',()=>setZoom(map.getZoom()))
    const observer = new ResizeObserver(()=>{
      const before = map.getSize()
      if (before.x !== element.clientWidth || before.y !== element.clientHeight) {
        map.invalidateSize({pan:false})
        fitRef.current(false)
      }
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      release()
      element.removeEventListener('pointerdown',interrupt)
      map.remove()
      mapRef.current=null
      initialized.current=false
    }
  },[])

  const initialized = useRef(false)
  useEffect(()=>{
    const map = mapRef.current
    if (!map) return
    const bounds = L.latLngBounds(positions.map(p=>projectPoint(p,center)))
    // In the western demo collection the coast and the ocean are part of the context.
    if (!trip && trips.length > 1 && trips.every(t => t.demo) && positions.every(([lng,lat]) => lng > -126 && lng < -105 && lat > 30 && lat < 50)) {
      bounds.extend([bounds.getCenter().lat, bounds.getWest() - 3.5])
    }
    const fit = (motion:boolean) => {
      map.stop()
      const size = map.getSize()
      const padding = L.point(Math.min(68,size.x*.12),Math.min(54,size.y*.12))
      if (!bounds.isValid()) { map.setView([40,-117],5,{animate:false}); return }
      const targetZoom = Math.min(stop ? 11 : 9, map.getBoundsZoom(bounds,false,padding.multiplyBy(2)))
      const midpoint = map.unproject(map.project(bounds.getNorthWest(),targetZoom).add(map.project(bounds.getSouthEast(),targetZoom)).divideBy(2),targetZoom)
      if (motion && animate()) map.flyTo(midpoint,targetZoom,{duration:.55,animate:true})
      else map.setView(midpoint,targetZoom,{animate:false})
    }
    fitRef.current=fit
    fit(initialized.current)
    initialized.current=true
  },[positions,center,stop,trip,trips])

  useEffect(()=>{
    const map = mapRef.current
    if (!map) return
    const layer = L.layerGroup().addTo(map)
    const badges: {point:L.LatLngTuple; button:HTMLButtonElement}[] = []
    const positionBadges = () => {
      const size = map.getSize()
      const placed: DOMRect[] = []
      for (const {point,button} of badges) {
        const x = map.latLngToContainerPoint(point).x
        button.dataset.left = String(x + button.offsetWidth + 20 > size.x && x > button.offsetWidth + 16)
        button.style.transform = ''
        const origin = button.getBoundingClientRect()
        for (let row = 0; row <= placed.length; row++) {
          const offset = row * (origin.height + 4)
          const candidate = new DOMRect(origin.x, origin.y + offset, origin.width, origin.height)
          if (placed.some(box => candidate.left < box.right + 3 && candidate.right > box.left - 3 &&
            candidate.top < box.bottom + 3 && candidate.bottom > box.top - 3)) continue
          button.style.transform = 'translateY(' + offset + 'px)'
          placed.push(candidate)
          break
        }
      }
    }
    const inks: RouteInk[] = []
    inkRef.current = inks
    function pickRoutes(where:L.LatLng, primary?:Trip) {
      if (!map) return
      const point = map.latLngToLayerPoint(where)
      const hits = inks.filter(item=>{
        const closest = item.line.closestLayerPoint(point)
        return item.trip === primary || (closest && closest.distanceTo(point)<=12)
      })
      choose(map,where,hits.map(({trip:t})=>({title:t.title,color:t.color,select:()=>current.current.onTrip(t.id)})))
    }
    function markerButton(t:Trip, point:L.LatLngTuple, label:string, kind:string, click:()=>void) {
      const button = document.createElement('button')
      button.type='button'
      button.className='atlas-'+kind
      button.style.setProperty('--route',t.color)
      button.setAttribute('aria-label',label)
      button.title=label
      L.DomEvent.disableClickPropagation(button)
      button.addEventListener('click',e=>{ e.stopPropagation(); click() })
      const marker = L.marker(point,{keyboard:false,interactive:false,zIndexOffset:kind==='badge'?900:500,icon:L.divIcon({html:button,className:'atlas-map-anchor',iconSize:[0,0]})}).addTo(layer)
      return {button,marker}
    }
    for (const [index,t] of trips.entries()) {
      const segments=t.segments.map(segment=>projectSegment(segment,center))
      const halo=L.polyline(segments,{color:'#ffffff',interactive:false}).addTo(layer)
      const line=L.polyline(segments,{color:CLARITY.route,interactive:false}).addTo(layer)
      const ink:RouteInk={trip:t,line,halo}
      inks.push(ink)
      const hit = L.polyline(segments,{weight:22,opacity:0,bubblingMouseEvents:false}).addTo(layer)
      hit.on('mouseover',()=>current.current.onHover(t.id))
      hit.on('mouseout',()=>current.current.onHover(null))
      hit.on('click',(event:L.LeafletMouseEvent)=>pickRoutes(event.latlng,t))
      const active = t.id===tripId
      if (active && day?.segments?.length) {
        const paths=day.segments.map(segment=>projectSegment(segment,center))
        L.polyline(paths,{color:'#ffffff',weight:6,interactive:false}).addTo(layer)
        L.polyline(paths,{color:CLARITY.route,weight:3.6,interactive:false}).addTo(layer)
      }
      const dots = active ? t.stops : t.stops.filter((_,i)=> i===0 || i===t.stops.length-1)
      for (const s of dots) {
        const ll=projectPoint(s.coordinates,center)
        if (!active) {
          L.circleMarker(ll,{radius:4.4,color:t.color,weight:2,fillColor:'#fff9e8',fillOpacity:1,interactive:false}).addTo(layer)
          continue
        }
        const inDay = !day || day.stopIds.includes(s.id)
        const {button,marker}=markerButton(t,ll,s.name,'stop',()=>{
          const p=map.latLngToLayerPoint(ll)
          const choices=t.stops.filter(other=>map.latLngToLayerPoint(projectPoint(other.coordinates,center)).distanceTo(p)<14)
          choose(map,L.latLng(ll),choices.map(other=>({title:other.name,color:t.color,select:()=>current.current.onStop(other.id)})))
        })
        button.dataset.active=String(s.id===stopId)
        button.dataset.dim=String(!inDay)
        if (s.id===stopId) marker.bindTooltip(text(s.name),{permanent:true,direction:'top',offset:[0,-9],className:'atlas-stop-tip'}).openTooltip()
      }
      if (!tripId) {
        const segment=t.segments.reduce((largest,next)=>next.length>largest.length?next:largest,t.segments[0]??[])
        const anchor=segment[Math.floor(segment.length*.5)] ?? t.stops[0]?.coordinates
        if (!anchor) continue
        const ll=projectPoint(anchor,center)
        const {button}=markerButton(t,ll,t.title,'badge',()=>pickRoutes(L.latLng(ll),t))
        button.removeAttribute('aria-label')
        button.append(text(String(index+1).padStart(2,'0') + ' '),text(t.title))
        for (const event of ['pointerenter','focus']) button.addEventListener(event,()=>current.current.onHover(t.id))
        for (const event of ['pointerleave','blur']) button.addEventListener(event,()=>current.current.onHover(null))
        badges.push({point:ll,button})
        ink.badge=button
      }
      routeStyle(ink,tripId,current.current.hoverId)
    }
    positionBadges()
    map.on('moveend resize',positionBadges)
    return ()=>{map.off('moveend resize',positionBadges);map.closePopup();layer.remove();inkRef.current=[]}
  },[trips,tripId,day,stopId,center])

  useEffect(()=>{
    for (const ink of inkRef.current) routeStyle(ink,tripId,hoverId)
  },[tripId,hoverId])

  function stepZoom(delta:number) {
    const map=mapRef.current
    if (map) map.stop().setZoom(map.getZoom()+delta,{animate:animate()})
  }
  return <div className="atlas-map-frame">
    <div className="atlas-leaflet" ref={container} aria-label={t('Journey map. Use arrow keys to pan and plus or minus to zoom.', '旅行地图。使用方向键平移，加减键缩放。')} />
    <div className="atlas-north" aria-hidden="true"><span>N</span><i /></div>
    <div className="atlas-map-tools" aria-label={t('Map controls', '地图工具')} role="group">
      <button type="button" aria-label={t('Zoom in', '放大')} title={t('Zoom in', '放大')} onClick={()=>stepZoom(1)} disabled={zoom>=18}>+</button>
      <button type="button" aria-label={t('Zoom out', '缩小')} title={t('Zoom out', '缩小')} onClick={()=>stepZoom(-1)} disabled={zoom<=0}>−</button>
      <button type="button" aria-label={t('Reset map view', '还原地图视野')} title={t('Reset map view', '还原地图视野')} onClick={()=>fitRef.current(true)}><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M7 3H3v4m10-4h4v4M3 13v4h4m10-4v4h-4"/><circle cx="10" cy="10" r="2"/></svg></button>
    </div>
    {error && <div className="atlas-map-error" role="status">{error === 'Some basemap detail could not load.' ? t(error,'部分底图未能加载。') : t(error,'地图暂时无法打开，请通过旅行目录浏览路线。')}</div>}
  </div>
}
