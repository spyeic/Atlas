import type { ExpressionSpecification, FilterSpecification, LayerSpecification, SourceSpecification } from 'maplibre-gl'
import { all, demSource, FONT, is, isLine, isPoint, isPolygon, NAME_META, roadFilter, ROAD_CLASSES, z, zl } from './vector-kit'

/**
 * Clarity: bright, quiet geography in the manner of a modern phone map — soft relief, saturated
 * water, green parks, white streets with golden highways. Shared by the homepage atlas and option A
 * of the style comparison page, so both draw exactly the same cartography.
 */
export const CLARITY = {
  land: '#f4f2ed', water: '#9fd1f5', waterLabel: '#3f7fb5', park: '#c6e5b8', wood: '#d7eacb',
  ink: '#1d2127', inkSoft: '#4a5059', inkFaint: '#7d838c',
  route: '#0a7cff', routeCasing: '#0656c6', start: '#30b84c', end: '#f0453a',
}

type Options = {
  /** Text for major labels (oceans, states, cities). */
  name: ExpressionSpecification
  /** Text for minor labels (towns, parks, peaks, roads). */
  minorName: ExpressionSpecification
  /** Extra filter for place labels, used to hide towns that a trip marker already names. */
  placeFilter: FilterSpecification
}

/** Ground and road layers drawn beneath route lines, and label layers drawn above them. */
export function clarityLayers({ name, minorName, placeFilter }: Options): { ground: LayerSpecification[]; labels: LayerSpecification[] } {
  const c = CLARITY
  const road = (id: string, classes: string[], color: string, width: number[], minzoom = 0, casing?: string, casingExtra = 1.4): LayerSpecification[] => {
    const layers: LayerSpecification[] = []
    if (casing) layers.push({ id: id + '-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casing, 'line-width': z(...width.map((v, i) => (i % 2 ? v + casingExtra : v))) } })
    layers.push({ id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: roadFilter(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': z(...width) } })
    return layers
  }
  const ground: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'hillshade', type: 'hillshade', source: 'dem', maxzoom: 15, paint: { 'hillshade-exaggeration': zl(4, .32, 10, .42, 13, .2), 'hillshade-shadow-color': '#8592a0', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#9aa6b2', 'hillshade-illumination-anchor': 'viewport' } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'wood', 'forest'), paint: { 'fill-color': c.wood, 'fill-opacity': zl(4, .55, 9, .75, 14, .5) } },
    { id: 'grass', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'grass', 'scrub'), paint: { 'fill-color': '#e2eed8', 'fill-opacity': .55 } },
    { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: is('class', 'sand', 'beach'), paint: { 'fill-color': '#f5ecd2' } },
    { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 8, filter: is('class', 'residential', 'suburb', 'neighbourhood', 'commercial', 'retail'), paint: { 'fill-color': '#ebe7e1', 'fill-opacity': zl(8, .4, 12, .8) } },
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', filter: isPolygon, paint: { 'fill-color': c.park, 'fill-opacity': zl(4, .6, 10, .78) } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', filter: all(isPolygon, ['!=', ['get', 'brunnel'], 'tunnel']), paint: { 'fill-color': c.water } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 8, filter: is('class', 'river', 'canal'), paint: { 'line-color': c.water, 'line-width': z(8, .8, 14, 3) } },
    { id: 'aeroway', type: 'fill', source: 'omt', 'source-layer': 'aeroway', minzoom: 10, filter: isPolygon, paint: { 'fill-color': '#e4e2ea' } },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#e5e1da', 'fill-outline-color': '#d8d2c9' } },
    { id: 'boundary-state', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#b8acd0', 'line-width': zl(4, .8, 10, 1.6), 'line-dasharray': [3, 2] } },
    { id: 'boundary-country', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': '#a597c2', 'line-width': zl(3, 1, 10, 2.2) } },
    ...road('road-minor', ROAD_CLASSES.minor, '#ffffff', [12, .6, 14, 4, 18, 18], 12, '#e2ddd5', 1),
    ...road('road-secondary', ROAD_CLASSES.secondary, '#ffffff', [8, .6, 12, 2.4, 18, 22], 8, '#d8d2c8'),
    ...road('road-primary', ROAD_CLASSES.primary, '#ffffff', [6, .7, 12, 3.4, 18, 26], 6, '#d1cbc0'),
    ...road('road-trunk', ROAD_CLASSES.trunk, '#ffe08a', [5, .8, 12, 4, 18, 28], 5, '#e7b74e'),
    ...road('road-motorway', ROAD_CLASSES.motorway, '#ffd35e', [4, .9, 12, 4.6, 18, 30], 4, '#dd9f2c'),
  ]
  const labels: LayerSpecification[] = [
    { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', metadata: NAME_META, filter: all(isPoint, is('class', 'ocean', 'sea', 'bay', 'lake')), layout: { 'text-field': name, 'text-font': FONT.regular, 'text-size': ['match', ['get', 'class'], 'ocean', 16, 'sea', 14, 12], 'text-letter-spacing': ['match', ['get', 'class'], 'ocean', .3, .08], 'text-max-width': 6 }, paint: { 'text-color': c.waterLabel, 'text-halo-color': '#cbe6fa', 'text-halo-width': .8 } },
    { id: 'park-label', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 8, metadata: NAME_META, filter: all(isPoint, ['<=', ['get', 'rank'], 4]), layout: { 'text-field': minorName, 'text-font': FONT.bold, 'text-size': zl(8, 10.5, 13, 13), 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#3b8a3e', 'text-halo-color': '#f1f7ec', 'text-halo-width': 1.2 } },
    { id: 'road-shield', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 8, filter: all(isLine, is('network', 'us-highway', 'us-interstate', 'us-state'), ['<=', ['get', 'ref_length'], 4]), layout: { 'text-field': ['get', 'ref'], 'text-font': FONT.bold, 'text-size': 10, 'icon-image': 'clarity-shield', 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 4, 2, 4], 'symbol-placement': 'line', 'symbol-spacing': 360, 'icon-rotation-alignment': 'viewport', 'text-rotation-alignment': 'viewport' }, paint: { 'text-color': '#55504a' } },
    { id: 'road-label', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13, metadata: NAME_META, filter: all(isLine, is('class', 'primary', 'secondary', 'tertiary', 'minor')), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 11, 'symbol-placement': 'line' }, paint: { 'text-color': '#5f646b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
    { id: 'peak', type: 'symbol', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 11, metadata: NAME_META, filter: ['<=', ['get', 'rank'], 3], layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': 10.5, 'text-offset': [0, .7], 'text-anchor': 'top', 'icon-image': 'triangle_11', 'icon-size': .7 }, paint: { 'text-color': '#7b6f60', 'text-halo-color': '#f4f2ed', 'text-halo-width': 1.2, 'icon-opacity': .55 } },
    { id: 'state-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, maxzoom: 8, metadata: NAME_META, filter: is('class', 'state'), layout: { 'text-field': name, 'text-font': FONT.bold, 'text-size': zl(4, 10, 7, 12.5), 'text-transform': 'uppercase', 'text-letter-spacing': .26, 'text-max-width': 9 }, paint: { 'text-color': '#9aa0a8', 'text-halo-color': c.land, 'text-halo-width': 1 } },
    { id: 'village-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10, metadata: NAME_META, filter: all(is('class', 'village', 'hamlet', 'suburb'), placeFilter), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': zl(10, 10.5, 14, 13), 'text-max-width': 7 }, paint: { 'text-color': c.inkFaint, 'text-halo-color': '#ffffff', 'text-halo-width': 1.3 } },
    { id: 'town-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 7, metadata: NAME_META, filter: all(is('class', 'town'), placeFilter), layout: { 'text-field': minorName, 'text-font': FONT.regular, 'text-size': zl(7, 11, 12, 15), 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': c.inkSoft, 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
    { id: 'city-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, metadata: NAME_META, filter: all(is('class', 'city'), placeFilter), layout: { 'text-field': name, 'text-font': FONT.bold, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'rank'], [1, 2], 12.5, 11], 10, ['match', ['get', 'rank'], [1, 2], 19, 16]], 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'], 'text-variable-anchor': ['center', 'left', 'right'], 'text-radial-offset': .4 }, paint: { 'text-color': c.ink, 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } },
  ]
  return { ground, labels }
}

/** Raster elevation sources: one for hillshading and a separate one for optional 3D terrain. */
export function claritySources(): Record<string, SourceSpecification> {
  return { dem: demSource(), terrain: demSource() }
}

/** Ids of place-label layers whose filter combines with {@link Options.placeFilter}. */
export const CLARITY_PLACE_LAYERS = ['village-label', 'town-label', 'city-label']
