export type Coordinate = [longitude: number, latitude: number]
/** `width` and `height` are the file's displayed pixel size, measured at build time when the format allows. */
export type Photo = { src: string; alt: string; caption?: string; width?: number; height?: number }
export type Stop = { id: string; name: string; coordinates: Coordinate; description?: string; photo?: Photo }
export type Day = { title: string; description?: string; stopIds: string[]; segments?: Coordinate[][] }
export type Trip = { id: string; title: string; region: string; color: string; demo: boolean; source: 'planned' | 'reconstructed' | 'recorded'; description?: string; startDate?: string; endDate?: string; distanceKm?: number; cover?: Photo; photos: Photo[]; days: Day[]; stops: Stop[]; segments: Coordinate[][] }
export type MapProps = { trips: Trip[]; tripId: string | null; hoverId: string | null; dayIndex: number | null; stopId: string | null; onTrip: (id: string) => void; onHover: (id: string | null) => void; onStop: (id: string) => void; hoverStopId?: string | null; onHoverStop?: (id: string | null) => void }
