# Reconstructed trips

The trip dates and stop order come from the supplied itineraries. The bundled lines and estimated driving distances come from the [FOSSGIS car routing service](https://routing.openstreetmap.de/) using [OSRM](https://project-osrm.org/docs/v26.4.0/http#route-service) and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Each file stores the full route split at its stops, with day sections referencing consecutive zero-based legs. Distances use the routing graph available when the files were generated. The exact roads driven, local mileage and historical road conditions could differ.

City pins use representative public streets. Seattle departure and return use distinct points on Roy Street by Seattle Center and South Jackson Street by King Street Station. Overnight towns use the same point at arrival and next departure. Davis is the end of June 9 and the start of June 11, with no driving on June 10. [Seattle Center parking](https://seattlecenter.com/visitor-info/parking), [Seattle King Street Station](https://www.mayor.seattle.gov/arts/experience/galleries/arts-at-king-street-station-gallery)

The landmark pins use mapped vehicle access near the main parking area at Cape Meares, the Devils Punchbowl parking area in Otter Rock, the lighthouse lot at Yaquina Head and the US 101 parking lot at Sea Lion Caves. [Oregon State Parks at Cape Meares](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=131), [Oregon State Parks at Devils Punchbowl](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=156), [BLM Yaquina Head map](https://www.blm.gov/documents/oregon-washington/public-room/map/oregon-yaquina-head), [Sea Lion Caves directions](https://www.sealioncaves.com/location/)

The June route uses Rim Village parking, the main Smith Rock parking area on Northeast Crooked River Drive and the westbound I-84 Exit 31 lot at Multnomah Falls. An OR 62 shaping point near Chiloquin at `[-121.9018516, 42.5515685]` sends both Crater Lake legs through the south entrance and Munson Valley Road. The line turns back at Rim Village and rejoins US 97 toward Bend. [NPS Crater Lake directions](https://www.nps.gov/crla/planyourvisit/directions.htm), [Oregon State Parks Smith Rock map](https://stateparks.oregon.gov/index.cfm?do=main.loadFile&load=_siteFiles%2Fpublications%2F%2FSmith_Rock_Trail_Map%28Web%29112059.pdf), [ODOT Multnomah Falls parking](https://www.oregon.gov/odot/waterfall-corridor-permits/pages/default.aspx)

On March 20 the Olympia → Cannon Beach leg follows WA 8 west, connects via US 12 to Aberdeen, and takes US 101 south through Raymond, Seaview and Astoria. Intermediate highway points shape the line without adding journal stops.

All itinerary waypoints for the Oregon Coast Loop and Cascades and California snapped within 10 m of the representative input points. The OSRM requests used `steps=true`, `geometries=geojson`, `overview=full` and `continue_straight=false`. The joined legs match the full OSRM overviews.

| Date (2026) | From → to | Estimated km |
| --- | --- | ---: |
| Mar 20 | Seattle → Cannon Beach | 358.3 |
| Mar 21 | Cannon Beach → Eugene | 382.6 |
| Mar 22 | Eugene → Seattle | 456.5 |
| | **Oregon Coast Loop** | **1,197.4** |
| Jun 8 | Seattle → Albany | 394.3 |
| Jun 9 | Albany → Davis | 815.7 |
| Jun 10 | Davis | 0.0 |
| Jun 11 | Davis → Klamath Falls | 474.0 |
| Jun 12 | Klamath Falls → Hood River | 589.0 |
| Jun 13 | Hood River → Seattle | 380.5 |
| | **Cascades and California** | **2,653.6** |

California Coast to Davis uses US 101 and CA 68 between San Luis Obispo and Carmel. A US 101 shaping point north of Paso Robles at `[-120.697154, 35.662271]` keeps the September 2025 reconstruction inland while Highway 1 through Big Sur was closed at Regent’s Slide. The two routing legs around this point are joined, so only the supplied itinerary stops appear in the journal. Point Pinos uses Asilomar Avenue near the lighthouse entrance. [Caltrans Regent’s Slide project](https://dot.ca.gov/caltrans-near-me/district-5/district-5-current-projects/05-1r640), [Pacific Grove coastal access plan](https://files.cityofpacificgrove.org/Document_Center/Departments/Community%20Development/Programs%20%26%20Projects/Local%20Coastal%20Program/2020%20Certified%20Local%20Coastal%20Program/Land%20Use%20Plan%20as%20amended%20%20%28Clean%20-%20Posted%2006-23-2025%29.pdf#page=105)

San Diego and La Jolla uses I-5 for the main driving legs and Coast Boulevard for access to La Jolla Cove. The itinerary includes lodging in San Diego. March 25 has no supplied driving legs.

| Date | From → to | Estimated km |
| --- | --- | ---: |
| Sep 20, 2025 | Anaheim → San Luis Obispo | 358.8 |
| Sep 21, 2025 | San Luis Obispo → Davis | 536.5 |
| | **California Coast to Davis** | **895.3** |
| Mar 24, 2026 | Anaheim → San Diego | 154.1 |
| Mar 25, 2026 | — | — |
| Mar 26, 2026 | San Diego → Anaheim | 161.8 |
| | **San Diego and La Jolla** | **315.8** |

## Sedona and Monument Valley

The November 27 leg from Sedona to Flagstaff goes south on SR 89A to Cottonwood, then takes SR 260 toward Camp Verde and I-17 north. On November 29, the drive from Flagstaff to Devil's Bridge Trail takes I-17 south and SR 179, then continues through West Sedona to Dry Creek Vista. Both detours bypass the SR 89A closure through Oak Creek Canyon. [ADOT closure report](https://azdot.gov/news/adot-repairing-sr-89a-through-oak-creek-canyon-closure-continues), [Sedona Shuttle trailhead locations](https://sedonashuttle.com/how-to-ride/)

Central Phoenix and downtown Flagstaff stand in for the exact departure, return and lodging addresses. Both Flagstaff overnight stops use the same pin, and each following day starts at the previous night's stop. Bell Rock uses the Bell Rock Vista access road. The November 28 reconstruction follows US 89, US 160 and US 163 in both directions, turning at the Monument Valley visitor center parking area. The final leg to Phoenix uses SR 179 and I-17. The distance covers driving to the trail access and visitor center. [U.S. Forest Service Bell Rock access guide](https://www.fs.usda.gov/media/251704), [Navajo Nation Parks & Recreation](https://navajonationparks.org/where-to-go/monument-valley/)

| Date (2026) | From → to | Estimated km |
| --- | --- | ---: |
| Nov 27 | Phoenix → Bell Rock → Sedona → Flagstaff | 332.4 |
| Nov 28 | Flagstaff → Monument Valley → Flagstaff | 566.4 |
| Nov 29 | Flagstaff → Devil's Bridge Trail → Phoenix | 294.9 |
| | **Sedona and Monument Valley** | **1,193.8** |
