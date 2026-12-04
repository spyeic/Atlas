import messages from '../demo/content/zh-CN.json'
import type { Photo, Trip } from './contract'

const translations: Record<string, string> = messages
const translate = (text: string) => translations[text] ?? text
const prose = (text?: string) => text && translate(text)
// Captions credit a place and a photographer, so they keep their authored spelling.
const photo = (p: Photo): Photo => ({ ...p, alt: translate(p.alt) })

/**
 * Chinese edition of a demo trip. Only prose is translated: trip titles, regions, stop names and
 * photo captions are geographic names and keep their authored (English or local) spelling in both
 * languages, matching the labels on the map.
 */
export function chineseTrip(trip: Trip): Trip {
  if (!trip.demo) return trip
  return {
    ...trip,
    description: prose(trip.description), photos: trip.photos.map(photo),
    cover: trip.cover && photo(trip.cover),
    days: trip.days.map(day => ({ ...day, title: translate(day.title), description: prose(day.description) })),
    stops: trip.stops.map(stop => ({ ...stop, description: prose(stop.description), photo: stop.photo && photo(stop.photo) })),
  }
}
