import * as L from 'leaflet'
import cities from './cities.json'
import countries from './countries.json'
import { nearestLongitude } from './geometry'

const asset = (file: string) => import.meta.env.BASE_URL + 'cartography/' + file

function loadImage(file: string) {
  const image = new Image()
  image.src = asset(file)
  return image.decode().then(() => image)
}

type Label = [name: string, lat: number, lon: number, minimumZoom: number, style: string]
const regions: Label[] = [
  ['Pacific Ocean', 39.8, -125.9, 2, 'ocean'], ['Pacific Ocean', 35.5, -123.8, 4.2, 'ocean'],
  ['WASHINGTON', 47.45, -119.6, 3.7, 'state'], ['OREGON', 43.94, -119.65, 3.7, 'state'],
  ['CALIFORNIA', 36.23, -119.65, 3.7, 'state'], ['NEVADA', 39.05, -116.64, 3.7, 'state'],
  ['UTAH', 39.25, -111.55, 3.7, 'state'], ['IDAHO', 44.72, -114.4, 3.7, 'state'],
  ['ARIZONA', 34.42, -111.45, 3.7, 'state'], ['MONTANA', 47.16, -109.4, 3.7, 'state'],
  ['WYOMING', 43.2, -107.55, 3.7, 'state'], ['COLORADO', 39.01, -105.5, 3.7, 'state'],
  ['NEW MEXICO', 34.72, -105.84, 3.7, 'state'], ['BRITISH COLUMBIA', 50.74, -123.4, 4.3, 'state'],
  ['ALBERTA', 51.55, -114.55, 4.3, 'state'], ['BAJA CALIFORNIA', 30.83, -115.26, 4.5, 'state'],
  ['Sierra Nevada', 37.42, -119.13, 5, 'range'], ['Great Basin', 40.55, -116.85, 5, 'range'],
  ['Cascade Range', 44.16, -122.05, 5.6, 'range'], ['Mojave Desert', 35.0, -116.33, 5, 'range'],
  ['Rocky Mountains', 44.7, -111.57, 4.6, 'range'], ['Colorado Plateau', 36.22, -110.09, 5.3, 'range'],
  ['UNITED STATES', 38.9, -99.5, 1, 'country'], ['CANADA', 55.1, -106.5, 1, 'country'], ['MEXICO', 25.4, -104.4, 1, 'country'],
]
type Place = [string, number, number, number]
const labels: Label[] = [...regions,
  ...(countries as Place[]).map(([name,lat,lon,min]): Label => [name,lat,lon,min,'country']), ...(cities as [string, number, number, number][]).map(([name, lat, lon, min]): Label => [name, lat, lon, min, 'city'])]

export function addBasemap(map: L.Map, onError: () => void, onReady: () => void) {
  let active = true
  const world = loadImage('world.webp')
  const west = loadImage('west.webp')
  // One decoded relief sheet services every tile, including zooms between native scales.
  const images = Promise.allSettled([world, west])
  class AtlasGrid extends L.GridLayer {
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 256
      void images.then(([global, regional]) => {
        if (!active) return
        const ctx = tile.getContext('2d')
        if (!ctx) { done(new Error('Canvas unavailable'), tile); return }
        const n = 2 ** coords.z
        const x = ((coords.x % n) + n) % n
        if (global.status === 'fulfilled') {
          const image = global.value
          ctx.drawImage(image, image.width*x/n, image.height*coords.y/n, image.width/n, image.height/n, 0, 0, 256, 256)
        }
        if (regional.status === 'fulfilled') {
          const k = n / 128
          const left = (17*k-x)*256, top = (42*k-coords.y)*256
          const width = 14*k*256, height = 13*k*256
          if (left < 256 && top < 256 && left+width>0 && top+height>0) {
            // Clip in source space to avoid allocating oversized draw surfaces at street zooms.
            const a = Math.max(0,left), b = Math.max(0,top)
            const w = Math.min(256,left+width)-a, h = Math.min(256,top+height)-b
            const image = regional.value
            ctx.drawImage(image,(a-left)/width*image.width,(b-top)/height*image.height,w/width*image.width,h/height*image.height,a,b,w,h)
          }
        }
        done(undefined, tile)
      })
      return tile
    }
  }
  new AtlasGrid({keepBuffer:1,updateWhenIdle:true}).once('load', () => { if (active) onReady() }).addTo(map)
  void images.then(results => { if (active && results.some(r => r.status === 'rejected')) onError() })
  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    minZoom: 8, maxZoom: 18, keepBuffer: 1, className:'atlas-streets', attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  })
  streets.on('tileerror', (event: L.TileErrorEvent) => {
    event.tile.style.visibility = 'hidden'
  })
  const syncStreets = () => {
    if (map.getZoom() >= 8) { if (!map.hasLayer(streets)) streets.addTo(map) }
    else streets.remove()
  }
  const layer = L.layerGroup().addTo(map)
  map.createPane('geography').style.zIndex = '350'
  function drawLabels() {
    syncStreets()
    layer.clearLayers()
    const size = map.getSize(), level = map.getZoom()
    const occupied: number[][] = []
    let hasOceanLabel = false
    if (level >= 8 && streets.getContainer()?.querySelector('.leaflet-tile-loaded')) return
    for (const [name, lat, lon, minimum, style] of labels) {
      if (level < minimum || (style === 'country' && level > 5.5)) continue
      const ll = L.latLng(lat, nearestLongitude(lon,map.getCenter().lng))
      const {x,y} = map.latLngToContainerPoint(ll)
      if (x < -80 || x > size.x+80 || y < -15 || y > size.y+15) continue
      const half = name.length*(style === 'state' ? 4.8 : style === 'ocean' ? 6.8 : 3.1)+4
      if (style === 'ocean' && (hasOceanLabel || x-half < 5 || x+half > size.x-5 || y < 20 || y > size.y-20)) continue
      const box = style === 'city' ? [x, y-8, x+half*2, y+8] : [x-half, y-8, x+half, y+8]
      if (occupied.some(r=>r[2]>box[0] && r[0]<box[2] && r[3]>box[1] && r[1]<box[3])) continue
      occupied.push(box)
      if (style === 'ocean') hasOceanLabel = true
      const span = document.createElement('span')
      span.className = 'atlas-geo-'+style
      // Geographic names keep their English spelling in both interface languages.
      span.textContent = name
      L.marker(ll,{pane:'geography',interactive:false,keyboard:false,icon:L.divIcon({className:'atlas-geolabel',html:span,iconSize:[0,0]})}).addTo(layer)
    }
  }
  map.on('moveend resize',drawLabels)
  window.addEventListener('milemark-language', drawLabels)
  drawLabels()
  map.attributionControl.addAttribution('<a href="'+asset('credits.txt')+'" target="_blank" rel="noopener">Natural Earth · Mapzen</a>')
  return () => { active=false; window.removeEventListener('milemark-language',drawLabels); map.off('moveend resize',drawLabels) }
}
