import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { CLARITY, clarityLayers, claritySources } from '../../map/clarity-basemap'
import { baseStyle, notStop, FONT, nameExpr, type StyleContext, z } from '../map-kit'

export { CLARITY }

/**
 * A — Clarity. The shared Clarity basemap with a bold blue directions line and GL-drawn
 * waypoints that collide with labels instead of covering them.
 */
export function clarityStyle(ctx: StyleContext): StyleSpecification {
  const c = CLARITY
  const { ground, labels } = clarityLayers({ name: nameExpr(ctx.lang), minorName: nameExpr(ctx.lang, true), placeFilter: notStop(ctx) })
  const layers: LayerSpecification[] = [
    ...ground,
    { id: 'route-halo', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': z(5, 9, 10, 13, 15, 22), 'line-opacity': .92 } },
    { id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.routeCasing, 'line-width': z(5, 6, 10, 9, 15, 16) } },
    { id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.route, 'line-width': z(5, 4, 10, 6.5, 15, 12) } },
    ...labels,
    { id: 'stop-dot', type: 'circle', source: 'stops', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['case', ['boolean', ['feature-state', 'selected'], false], 12, 9], 12, ['case', ['boolean', ['feature-state', 'selected'], false], 15, 11]],
      'circle-color': ['case', ['get', 'first'], c.start, ['get', 'last'], c.end, c.route],
      'circle-stroke-color': '#ffffff', 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'selected'], false], 3.5, 2.5],
      'circle-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .45, 1], 'circle-stroke-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .6, 1],
    } },
    { id: 'stop-number', type: 'symbol', source: 'stops', layout: { 'text-field': ['to-string', ['+', ['get', 'index'], 1]], 'text-font': FONT.bold, 'text-size': z(5, 10.5, 12, 12.5), 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#ffffff', 'text-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .7, 1] } },
    // Invisible collision boxes so basemap labels make way for the GL-drawn waypoints.
    { id: 'stop-blocker', type: 'symbol', source: 'stops', layout: { 'icon-image': 'clarity-blocker', 'icon-size': z(5, .8, 12, 1), 'icon-allow-overlap': true }, paint: { 'icon-opacity': 0 } },
    { id: 'stop-label', type: 'symbol', source: 'stops', metadata: { 'milemark:stop': true }, layout: { 'text-field': ['get', 'name'], 'text-font': FONT.bold, 'text-size': z(5, 12, 12, 14.5), 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.15, 'text-justify': 'auto', 'text-max-width': 9, 'symbol-sort-key': ['case', ['any', ['get', 'first'], ['get', 'last']], 0, 1] }, paint: { 'text-color': ['case', ['boolean', ['feature-state', 'dim'], false], '#8d939b', c.ink], 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
  ]
  return baseStyle(ctx, layers, claritySources())
}
