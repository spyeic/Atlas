import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { all, baseStyle, notStop, FONT, is, isPoint, isPolygon, NAME_META, nameExpr, roadFilter, ROAD_CLASSES, type StyleContext, z, zl } from '../map-kit'

/**
 * C — Stay. A calm, near-monochrome base that recedes behind the content: no relief, no shields,
 * sparse labels and pale water, so DOM price-tag style place pills and photo cards do the talking.
 * The route is a fine charcoal line; the selected day is drawn solid and the rest dashed.
 */
export const STAY = { land: '#f7f6f3', water: '#cfe3ec', waterLabel: '#6e93a8', park: '#e1ecd9', ink: '#222222', inkSoft: '#6a6a6a' }

export function stayStyle(ctx: StyleContext): StyleSpecification {
  const c = STAY
  const name = nameExpr(ctx.lang)
  const minorName = nameExpr(ctx.lang, true)
  const road = (id: string, classes: string[], color: string, width: number[], minzoom: number, casing: string): LayerSpecification[] => [
    { id: id + '-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casing, 'line-width': z(...width.map((v, i) => (i % 2 ? v + 1.2 : v))) } },
    { id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': z(...width) } },
  ]
  const selected: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false]
  const layers: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'wood', 'forest'), paint: { 'fill-color': '#e9efe2', 'fill-opacity': zl(4, .55, 12, .7) } },
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', filter: isPolygon, paint: { 'fill-color': c.park, 'fill-opacity': zl(4, .55, 10, .8) } },
    { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'sand', 'beach'), paint: { 'fill-color': '#f2eee2' } },
    { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 9, filter: is('class', 'residential', 'suburb', 'neighbourhood', 'commercial', 'retail'), paint: { 'fill-color': '#efedea', 'fill-opacity': .8 } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', filter: all(isPolygon, ['!=', ['get', 'brunnel'], 'tunnel']), paint: { 'fill-color': c.water } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 10, filter: is('class', 'river', 'canal'), paint: { 'line-color': c.water, 'line-width': z(10, .8, 14, 2.4) } },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#ebe9e5' } },
    { id: 'boundary-state', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#cfcbc4', 'line-width': 1, 'line-dasharray': [2, 2] } },
    { id: 'boundary-country', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#bdb8b0', 'line-width': 1.4 } },
    ...road('road-minor', ROAD_CLASSES.minor, '#ffffff', [11, .5, 14, 3, 18, 16], 11, '#e2ded8'),
    ...road('road-secondary', ROAD_CLASSES.secondary, '#ffffff', [8, .5, 12, 2.2, 18, 18], 8, '#dcd8d1'),
    ...road('road-primary', [...ROAD_CLASSES.primary, ...ROAD_CLASSES.trunk], '#ffffff', [6, .6, 12, 3.2, 18, 22], 6, '#d3cec6'),
    ...road('road-motorway', ROAD_CLASSES.motorway, '#ffffff', [5, .8, 12, 3.8, 18, 26], 5, '#c9c3ba'),
    { id: 'route-ghost', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.ink, 'line-width': z(5, 2, 12, 3), 'line-opacity': ['case', selected, 0, .55], 'line-dasharray': [1.5, 1.6] } },
    { id: 'route-halo', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': z(5, 7, 12, 10), 'line-opacity': ['case', selected, 1, 0] } },
    { id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.ink, 'line-width': z(5, 3, 12, 4.5), 'line-opacity': ['case', selected, 1, 0] } },
    { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', metadata: NAME_META, filter: all(isPoint, is('class', 'ocean', 'sea', 'bay')), layout: { 'text-field': name, 'text-font': FONT.regular, 'text-size': ['match', ['get', 'class'], 'ocean', 14, 11.5], 'text-letter-spacing': .12, 'text-max-width': 6 }, paint: { 'text-color': c.waterLabel } },
    { id: 'village-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 11, metadata: NAME_META, filter: all(is('class', 'village', 'hamlet'), notStop(ctx)), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 11.5, 'text-max-width': 7 }, paint: { 'text-color': '#9a9a9a', 'text-halo-color': c.land, 'text-halo-width': 1.4 } },
    { id: 'park-label', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 9, metadata: NAME_META, filter: all(isPoint, ['<=', ['get', 'rank'], 3]), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 11.5, 'text-max-width': 8 }, paint: { 'text-color': '#7a9a6e', 'text-halo-color': c.land, 'text-halo-width': 1.4 } },
    { id: 'town-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 9, metadata: NAME_META, filter: all(is('class', 'town'), notStop(ctx)), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': zl(9, 11, 13, 13.5), 'text-max-width': 7 }, paint: { 'text-color': '#8a8a8a', 'text-halo-color': c.land, 'text-halo-width': 1.4 } },
    { id: 'city-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, metadata: NAME_META, filter: all(all(is('class', 'city'), ['<=', ['get', 'rank'], 9]), notStop(ctx)), layout: { 'text-field': name, 'text-font': FONT.regular, 'text-size': zl(5, 11, 10, 15), 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#55524d', 'text-halo-color': c.land, 'text-halo-width': 1.6 } },
    // Invisible copies of the DOM pills (placed last, so first) keep basemap labels from hiding beneath them.
    { id: 'stop-blocker', type: 'symbol', source: 'stops', layout: { 'text-field': ['get', 'name'], 'text-font': FONT.bold, 'text-size': 13, 'text-anchor': 'bottom', 'text-offset': [0, -.5], 'text-padding': 10, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } },
  ]
  return baseStyle(ctx, layers)
}
