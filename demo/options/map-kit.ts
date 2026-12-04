import type { FilterSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl'
import type { Preview } from './preview'
import { routeFeatures, stopFeatures } from './preview'
import { ATTRIBUTION, type Lang, VECTOR } from '../../src/map/vector-kit'

export * from '../../src/map/vector-kit'

export type StyleContext = { lang: Lang; preview: Preview }

export function baseStyle(ctx: StyleContext, layers: LayerSpecification[], extra: Record<string, SourceSpecification> = {}): StyleSpecification {
  return {
    version: 8,
    glyphs: VECTOR.glyphs,
    sprite: VECTOR.sprite,
    sources: {
      omt: VECTOR.source,
      route: { type: 'geojson', data: routeFeatures(ctx.preview), promoteId: 'leg', attribution: ctx.preview.snapped ? ATTRIBUTION.route : undefined },
      stops: { type: 'geojson', data: stopFeatures(ctx.preview) },
      ...extra,
    },
    layers,
  }
}

/**
 * Hide basemap place labels that repeat a trip stop, so a town is named once — by the stop marker,
 * in the trip's own translation — rather than twice in slightly different words.
 */
export function notStop(ctx: StyleContext): FilterSpecification {
  return ['!', ['in', ['coalesce', ['get', 'name_en'], ['get', 'name']], ['literal', ctx.preview.placeNames]]] as FilterSpecification
}

/** Padding shared by every option so the three cameras are identical at the same container size. */
export function cameraPadding(width: number, height: number) {
  if (width >= 760) return { top: 56, bottom: 56, left: Math.min(392, width * 0.38), right: 56 }
  return { top: Math.min(124, height * .17), bottom: Math.min(236, height * .36), left: 28, right: 28 }
}

