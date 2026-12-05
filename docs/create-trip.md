# Create a Road Atlas trip

Copy the [trip template](../templates/trip.geojson) for the file structure. Replace its placeholder coordinates with the full geometry of the drive. Save one GeoJSON file per trip under `content/trips/`. The app discovers it automatically. For a multi-day example with a rest day, see [Cascades and California](../content/trips/2026-06-08-cascade-california-loop.geojson).

## 1. Choose the route source

Read the supplied itinerary in travel order. Identify each day’s stops, specified roads, entrances and detours. Resolve ambiguous place names when the choice changes the route. Omit dates, photos or mileage when the source material does not supply them. A route alone can still provide a trip overview.

| Available material | `properties.source` | How to build the geometry |
| --- | --- | --- |
| A recorded GPS track | `recorded` | Keep the sample order and meaningful breaks in the track. |
| An itinerary for a completed trip | `reconstructed` | Route between consecutive stops using OSRM and OpenStreetMap road data. |
| A proposed itinerary | `planned` | Use the intended route. Set `demo` to `true` for an illustrative trip. |

**Every driving leg must follow the road for its entire length.** For planned and reconstructed drives, request full road geometry from the driving router (OSRM: `geometries=geojson&overview=full`). Write the returned coordinate sequence in travel order, even when a leg contains thousands of positions. Preserve bends, switchbacks, ramps and turns. Never simplify a line to save space or draw straight connections between stops to fill a gap. If a leg cannot be routed, report the missing section and keep verified sections separate.

For a reconstructed drive, choose a point a car can reach at each stop, such as a trailhead parking lot. Read the driving distance in metres from each routed leg. If a known closure or detour changes the route, add intermediate routing points and join the resulting pieces into one leg. Reserve journal stops for places in the itinerary. To estimate `distanceKm`, sum the leg distances in metres and divide by 1,000. Omit the distance if you cannot establish it.

## 2. Write the GeoJSON

- **File and ID.** Use `YYYY-MM-DD-<id>.geojson` with the first day of the trip, or `<id>.geojson` for an undated trip. Give `properties.id` a unique, stable lowercase slug such as `oregon-coast-loop`. This ID forms the trip URL.
- **Trip details.** Use a single GeoJSON `Feature`. Put `title`, `region`, `source` and the boolean `demo` in `properties`. Keep all trip content in its authored language, including day titles, stop descriptions, photo captions and alt text. Use valid `YYYY-MM-DD` dates for optional `startDate` and `endDate`. The end date can equal or follow the start date.
- **Route.** Use a `LineString` for a continuous line. To associate separate legs with individual days, store them in travel order in `MultiLineString.coordinates`. Each line needs at least two positions in `[longitude, latitude]` order.
- **Stops.** Give each stop a trip-wide unique `id`, a `name` and `coordinates`. Give each day a `title` and list its `stopIds` in visiting order. Each ID can appear once per day. Two adjacent days can share an overnight stop.
- **Days.** Each day’s `segmentIndices` selects zero-based **leg indices** from the trip geometry. For two legs on day one, a rest day, and one leg on day three, use `[0, 1]`, `[]` and `[2]` respectively. Omit `days` if the itinerary has no daily breakdown.
- **Photos.** For `cover`, each entry in `photos`, and `stops[].photo`, supply a `src` relative to `content/photos/` and descriptive `alt` text. A `caption` is optional. Reuse the same file for a stop and its gallery entry. Seal private albums separately. [Trip photo conventions](../AGENTS.md#trip-photo-files)

For a complete example, inspect the `geometry.coordinates` and daily `segmentIndices` in the [Sedona and Monument Valley trip](../content/trips/2026-11-27-sedona-monument-valley-loop.geojson).

## 3. Verify the trip

Run the project checks from the repository root.

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The tests load the bundled trips with the app’s loader. If it reports a duplicate ID, invalid date, missing photo or out-of-range leg index, use the filename and field in the error to correct the data.

Run `npm run preview` and open `/trip/<id>`. Compare the endpoints, driving direction and detours against the itinerary. Zoom in on winding roads and interchanges to check that the line follows the pavement through each turn. For a multi-day trip, select each day and check its stops and highlighted legs. When handing off the file, identify the route source and any estimated or missing details.
