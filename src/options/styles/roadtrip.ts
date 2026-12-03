import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { all, baseStyle, notStop, demSource, FONT, is, isLine, isPoint, isPolygon, NAME_META, nameExpr, roadFilter, ROAD_CLASSES, type StyleContext, z, zl } from '../map-kit'

/**
 * B — Road trip. An outdoors road atlas: pronounced terrain, hatched public lands, peaks with
 * elevations, real US and California highway shields, and a heavy orange drive line with
 * direction chevrons and a progress overlay for drive playback.
 */
export const ROAD = {
  land: '#f3efe6', water: '#86bfe3', waterDeep: '#6aaed8', waterLabel: '#285f8f', wood: '#cfdfbb', publicLand: '#b5d39a', publicLine: '#4f8f45',
  ink: '#25221d', inkSoft: '#4d473d', route: '#ff6a1a', routeCasing: '#7d2c06', progress: '#ffd8a8', day: ['#ff6a1a', '#ff6a1a', '#ff6a1a'],
}

export function roadStyle(ctx: StyleContext): StyleSpecification {
  const c = ROAD
  const name = nameExpr(ctx.lang)
  const minorName = nameExpr(ctx.lang, true)
  const road = (id: string, classes: string[], color: string, width: number[], minzoom: number, casing: string): LayerSpecification[] => [
    { id: id + '-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casing, 'line-width': z(...width.map((v, i) => (i % 2 ? v + 1.6 : v))) } },
    { id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': z(...width) } },
  ]
  const layers: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'wood', 'forest'), paint: { 'fill-color': c.wood, 'fill-opacity': zl(4, .7, 12, .85) } },
    { id: 'scrub', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'grass', 'scrub'), paint: { 'fill-color': '#e3e6c8', 'fill-opacity': .6 } },
    { id: 'farm', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'farmland'), paint: { 'fill-color': '#efe9cf', 'fill-opacity': .7 } },
    { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'sand', 'beach'), paint: { 'fill-color': '#f4e3b8' } },
    { id: 'public-land', type: 'fill', source: 'omt', 'source-layer': 'park', filter: isPolygon, paint: { 'fill-color': c.publicLand, 'fill-opacity': zl(4, .5, 10, .55) } },
    { id: 'public-hatch', type: 'fill', source: 'omt', 'source-layer': 'park', minzoom: 7, filter: isPolygon, paint: { 'fill-pattern': 'road-hatch', 'fill-opacity': .55 } },
    { id: 'hillshade', type: 'hillshade', source: 'dem', maxzoom: 15, paint: { 'hillshade-exaggeration': zl(4, .62, 10, .7, 14, .4), 'hillshade-shadow-color': '#4a3f2c', 'hillshade-highlight-color': '#fffdf4', 'hillshade-accent-color': '#5d4e36', 'hillshade-illumination-direction': 315 } },
    { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 7, filter: is('class', 'residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'industrial'), paint: { 'fill-color': '#e9dcc7', 'fill-opacity': zl(7, .55, 12, .7) } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', filter: all(isPolygon, ['!=', ['get', 'brunnel'], 'tunnel']), paint: { 'fill-color': c.water } },
    { id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water', filter: all(isPolygon, is('class', 'ocean', 'sea', 'bay', 'lake')), paint: { 'line-color': c.waterDeep, 'line-width': zl(5, .6, 12, 1.4) } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 7, filter: is('class', 'river', 'canal', 'stream'), paint: { 'line-color': c.water, 'line-width': z(7, .6, 14, 2.6) } },
    { id: 'public-line', type: 'line', source: 'omt', 'source-layer': 'park', minzoom: 6, filter: isPolygon, paint: { 'line-color': c.publicLine, 'line-width': zl(6, .7, 12, 1.6), 'line-dasharray': [4, 2], 'line-opacity': .65 } },
    { id: 'boundary-state', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#8b7a99', 'line-width': zl(4, 1, 10, 2), 'line-dasharray': [5, 2, 1, 2] } },
    { id: 'boundary-country', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#7b6b8a', 'line-width': zl(3, 1.4, 10, 2.6) } },
    { id: 'track', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: roadFilter(ROAD_CLASSES.track), paint: { 'line-color': '#9c8566', 'line-width': 1, 'line-dasharray': [3, 2] } },
    ...road('road-minor', ROAD_CLASSES.minor, '#ffffff', [12, .5, 14, 3, 18, 16], 12, '#d6cdbf'),
    ...road('road-secondary', ROAD_CLASSES.secondary, '#fffaf0', [8, .5, 12, 2.4, 18, 20], 8, '#c7b79e'),
    ...road('road-primary', ROAD_CLASSES.primary, '#ffe9a8', [6, .7, 12, 3.4, 18, 24], 6, '#c9a457'),
    ...road('road-trunk', ROAD_CLASSES.trunk, '#f3b35b', [5, .9, 12, 4, 18, 26], 5, '#a8711f'),
    ...road('road-motorway', ROAD_CLASSES.motorway, '#e67b55', [4, 1, 12, 4.6, 18, 28], 4, '#9c3e1d'),
    { id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.routeCasing, 'line-width': z(5, 9, 10, 13, 15, 22), 'line-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .35, 1] } },
    { id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.route, 'line-width': z(5, 6, 10, 9, 15, 16), 'line-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .45, 1] } },
    { id: 'route-progress', type: 'line', source: 'progress', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.progress, 'line-width': z(5, 2.4, 10, 3.4, 15, 6) } },
    { id: 'route-arrows', type: 'symbol', source: 'route', minzoom: 6, layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'road-chevron', 'icon-size': z(6, .75, 12, 1.1), 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map' } },
    { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', metadata: NAME_META, filter: all(isPoint, is('class', 'ocean', 'sea', 'bay', 'lake')), layout: { 'text-field': name, 'text-font': FONT.italic, 'text-size': ['match', ['get', 'class'], 'ocean', 17, 'sea', 14, 12], 'text-letter-spacing': ['match', ['get', 'class'], 'ocean', .35, .1], 'text-max-width': 6 }, paint: { 'text-color': c.waterLabel, 'text-halo-color': '#b6dcf1', 'text-halo-width': .8 } },
    { id: 'public-label', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 7, metadata: NAME_META, filter: all(isPoint, ['<=', ['get', 'rank'], 6]), layout: { 'text-field': minorName, 'text-font': FONT.italic, 'text-size': zl(7, 10.5, 12, 13), 'text-max-width': 8, 'text-letter-spacing': .04, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#2f6b2a', 'text-halo-color': '#eef3e2', 'text-halo-width': 1.3 } },
    { id: 'peak', type: 'symbol', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 10, filter: ['<=', ['get', 'rank'], 3], layout: { 'text-field': ['concat', minorName, '\n', ['to-string', ['get', 'ele']], ' m'], 'text-font': FONT.regular, 'text-size': 10, 'text-offset': [0, .6], 'text-anchor': 'top', 'icon-image': 'triangle_11', 'icon-size': .8 }, paint: { 'text-color': '#6b4f2a', 'text-halo-color': '#f6f1e3', 'text-halo-width': 1.3 } },
    { id: 'poi', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 12, metadata: NAME_META, filter: is('class', 'campsite', 'attraction', 'lighthouse', 'fuel', 'viewpoint'), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 10.5, 'icon-image': ['match', ['get', 'class'], 'campsite', 'campsite_11', 'lighthouse', 'lighthouse_11', 'fuel', 'fuel_11', 'attraction_11'], 'text-offset': [0, .9], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 8 }, paint: { 'text-color': '#5a4a36', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 } },
    { id: 'shield-interstate', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 7, filter: all(isLine, is('network', 'us-interstate'), ['<=', ['get', 'ref_length'], 3]), layout: { 'icon-image': ['concat', 'us-interstate_', ['get', 'ref_length']], 'text-field': ['get', 'ref'], 'text-font': FONT.bold, 'text-size': 10, 'symbol-placement': ['step', ['zoom'], 'point', 8, 'line'], 'symbol-spacing': 260, 'icon-rotation-alignment': 'viewport', 'text-rotation-alignment': 'viewport' }, paint: { 'text-color': '#1d1d1d' } },
    { id: 'shield-us', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 8, filter: all(isLine, is('network', 'us-highway', 'us-state'), ['<=', ['get', 'ref_length'], 3]), layout: { 'icon-image': ['concat', ['get', 'network'], '_', ['get', 'ref_length']], 'text-field': ['get', 'ref'], 'text-font': FONT.bold, 'text-size': 10, 'symbol-placement': ['step', ['zoom'], 'point', 9, 'line'], 'symbol-spacing': 240, 'icon-rotation-alignment': 'viewport', 'text-rotation-alignment': 'viewport' }, paint: { 'text-color': '#1d1d1d' } },
    { id: 'state-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, maxzoom: 8, metadata: NAME_META, filter: is('class', 'state'), layout: { 'text-field': name, 'text-font': FONT.bold, 'text-size': zl(4, 11, 7, 14), 'text-transform': 'uppercase', 'text-letter-spacing': .4, 'text-max-width': 9 }, paint: { 'text-color': '#8d7c62', 'text-halo-color': c.land, 'text-halo-width': 1.2 } },
    { id: 'village-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10, metadata: NAME_META, filter: all(is('class', 'village', 'hamlet'), notStop(ctx)), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 11, 'text-max-width': 7 }, paint: { 'text-color': '#6d6455', 'text-halo-color': '#fbf8f0', 'text-halo-width': 1.4 } },
    { id: 'town-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 7, metadata: NAME_META, filter: all(is('class', 'town'), notStop(ctx)), layout: { 'text-field': minorName, 'text-font': FONT.bold, 'text-size': zl(7, 10.5, 12, 14), 'text-max-width': 7, 'text-transform': 'uppercase', 'text-letter-spacing': .06, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': c.inkSoft, 'text-halo-color': '#fbf8f0', 'text-halo-width': 1.6 } },
    { id: 'city-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, metadata: NAME_META, filter: all(is('class', 'city'), notStop(ctx)), layout: { 'text-field': name, 'text-font': FONT.bold, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'rank'], [1, 2], 13, 11.5], 10, ['match', ['get', 'rank'], [1, 2], 20, 16]], 'text-transform': 'uppercase', 'text-letter-spacing': .08, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'], 'icon-image': 'square_11', 'icon-size': ['step', ['zoom'], .55, 9, 0], 'text-variable-anchor': ['bottom', 'top', 'left', 'right'], 'text-radial-offset': .55 }, paint: { 'text-color': c.ink, 'text-halo-color': '#fbf8f0', 'text-halo-width': 1.8 } },
    // Reserve the footprint of the DOM teardrop pins (placed last, so first) so basemap labels move aside instead of hiding under them.
    { id: 'stop-blocker', type: 'symbol', source: 'stops', layout: { 'icon-image': 'clarity-blocker', 'icon-anchor': 'bottom', 'icon-size': 1.45, 'icon-allow-overlap': true }, paint: { 'icon-opacity': 0 } },
  ]
  return baseStyle(ctx, layers, {
    dem: demSource(),
    progress: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  })
}
