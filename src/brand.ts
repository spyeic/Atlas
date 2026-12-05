/**
 * Everything that makes this atlas *yours* lives here. Change the name,
 * the voice, the units and the ink colour without touching components.
 */
export type Brand = {
  /** Wordmark shown in the masthead and the document title. */
  name: string
  /** Short line under the wordmark. */
  tagline: string
  /** Small running header above the wordmark, e.g. "Vol. I". */
  edition: string
  /** Who keeps the atlas. Used in the colophon; leave empty to hide. */
  keeper: string
  /** Opening paragraph on the index page. */
  introduction: string
  /** Distance units for display. Data is always stored in kilometres. */
  units: 'mi' | 'km'
  /** BCP 47 locale for dates and numbers. */
  locale: string
  /** Primary ink accent (links, selection, focus). Any CSS colour. */
  accent: string
  /** Shown whenever any visible journey is demo content. */
  demoNotice: string
  /** Closing line in the colophon. */
  colophon: string
  /**
   * The lowercase letter that, with Ctrl (Windows, Linux) or ⌘ (macOS), shows or hides a journey's private
   * photographs. Empty shows them all the time. The page takes the chord from the browser, so avoid letters the
   * browser keeps (N, T, W, Q) or readers rely on (C, V, X, A, Z, F, P, R, L). It hides the section from casual
   * readers; only the password protects the photographs.
   */
  privateKey: string
}

export const brand: Brand = {
  name: 'Road Atlas',
  tagline: 'A personal atlas of roads taken',
  edition: 'United States · Field Edition',
  keeper: '',
  introduction:
    'Long drives, kept the way a surveyor keeps a notebook: the line on the map, the places worth stopping, and a few words about each day on the road.',
  units: 'mi',
  locale: 'en-US',
  accent: '#0b5fd0',
  demoNotice:
    'Sample journeys. These routes, stories and photographs are demonstration content, not a record of real travel.',
  colophon: 'Set in Newsreader, Cabin and IBM Plex Mono. Basemap data credited on the map.',
  privateKey: 'k',
}
