import { t } from '../language'
import { brand } from '../brand'
import type { Coordinate, Trip } from '../contract'

const KM_PER_MILE = 1.609344

export function distance(km: number | undefined, units = brand.units): string | null {
  if (km === undefined) return null
  const value = units === 'mi' ? km / KM_PER_MILE : km
  return `${Math.round(value).toLocaleString(t(brand.locale, 'zh-CN'))} ${t(units, units === 'mi' ? '英里' : '公里')}`
}

export function totalDistance(trips: Trip[]): string | null {
  const known = trips.filter((trip) => trip.distanceKm !== undefined)
  if (!known.length) return null
  return distance(known.reduce((sum, trip) => sum + (trip.distanceKm ?? 0), 0))
}

function parseDate(text: string): Date {
  const [y, m, d] = text.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const dateOptions = { timeZone: 'UTC' } as const

/** "June 3 – 9, 2024", "May 30 – June 2, 2024", "Dec 30, 2023 – Jan 2, 2024". */
export function dateRange(start?: string, end?: string, style: 'long' | 'short' = 'long'): string | null {
  if (!start && !end) return null
  const month = style === 'long' ? 'long' : 'short'
  const format = new Intl.DateTimeFormat(t(brand.locale, 'zh-CN'), { ...dateOptions, month, day: 'numeric', year: 'numeric' })
  if (!start || !end || start === end) return format.format(parseDate((start ?? end)!))
  try {
    return format.formatRange(parseDate(start), parseDate(end))
  } catch {
    return `${format.format(parseDate(start))} – ${format.format(parseDate(end))}`
  }
}

export function year(trip: Trip): string | null {
  return trip.startDate?.slice(0, 4) ?? trip.endDate?.slice(0, 4) ?? null
}

/** Calendar date of a given day of the trip, when the start date is known. */
export function dayDate(trip: Trip, index: number): string | null {
  if (!trip.startDate) return null
  const date = parseDate(trip.startDate)
  date.setUTCDate(date.getUTCDate() + index)
  if (trip.endDate && date > parseDate(trip.endDate)) return null
  return new Intl.DateTimeFormat(t(brand.locale, 'zh-CN'), { ...dateOptions, weekday: 'short', month: 'short', day: 'numeric' }).format(date)
}

/** Plate number as printed on the index and map badges: 01, 02 … */
export function plateNo(n: number): string {
  return String(n).padStart(2, '0')
}

/** 36.4321° N, 118.1234° W — survey-style coordinate label. */
export function coordinateLabel([lon, lat]: Coordinate): string {
  const ns = `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}`
  const ew = `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'W'}`
  return `${ns}  ${ew}`
}

export function plural(n: number, word: string, many = `${word}s`): string {
  const counters: Record<string, string> = {day: '天', stop: '个停靠点', plate: '条路线', journey: '段旅程'}
  // A space between Latin digits and Chinese counters, as in the distance labels.
  if (t('en', 'zh') === 'zh') return `${n} ${counters[word] ?? word}`
  return `${n.toLocaleString(t(brand.locale, 'zh-CN'))} ${n === 1 ? word : many}`
}

/** A CSS-ident-safe view-transition name for a trip element. */
export function vtName(kind: string, id: string): string {
  return `${kind}-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}
