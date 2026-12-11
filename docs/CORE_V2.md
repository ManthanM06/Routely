# TranzMetMMR Phase 1 study core

Run these commands from the feature worktree with Node 24 and Python 3. The compilers consume local files. Routing uses local memory and files.

```sh
npm ci --prefix Backend
npm --prefix Backend test
python3 scripts/compile-transit.py gtfs_compat.zip MMR municipal.json
node scripts/compile-timetable.js municipal.json timetable.bin
node Backend/core/compile-roads.js Bombay.osm.pbf roads.bin
MMR_TIMETABLE="$PWD/timetable.bin" MMR_ROADS="$PWD/roads.bin" node Backend/index.js
node scripts/benchmark-core.js
```

The timetable compiler also accepts a JSON manifest containing a `feeds` array of normalized feed paths and a `transfers` array. For multiple feeds, qualify transfer stop IDs as `namespace:stop_id`. Each shortcut carries seconds and walking meters. Optional stairs, width, density and lift attributes feed persona ranking. Use GTFS route type 1 and the tariff line identifier as route_short_name for metro, and route type 3 with the operator as agency_id for buses. Retain train_type on rail trips and use explicit stop times for every served halt. Operating days in calendar.txt are enforced when a date is supplied. Service exceptions in calendar_dates.txt require further support.

Without a timetable binary the server derives illustrative stop times from the bundled 66 rail services. Without a road binary it logs a geometric estimate. The peak scenario is simulated. A production release needs integrated CR, WR, Harbour, Trans-Harbour, Port and metro schedules, reviewed feeder and interchange inventories, a surveyed auto-exclusion polygon and observed disruption inputs.

## API

The running service exposes POST /api/v2/plan, POST /api/v2/fares/estimate, GET and POST /api/v2/disruptions and POST /api/v2/telemetry/delay. The schema bundle in Backend/api/v2.schema.json contains the named request schemas. Departure times and overlay windows use seconds since local service-day midnight. Delay submissions use a zero-based stop index. Submitting disruptions replaces the process-local snapshot. Telemetry and disruptions reset at restart. Both the unversioned and v1 station and route endpoints serve the web app.

## Fare and model assumptions

- BEST uses the supplied May 2025 adult and concession table through 50 km. Each further started 5 km adds ₹5 to the adult fare. Concessions beyond 50 km retain exact half rupees. The ₹2 outer toll is applied after the concession.
- Aqua uses the operator's 27-station matrix. Satellite bus tables and the Line 1 and Navi Mumbai distance-based schedules carry estimated confidence. Beyond the published 150 km rail table, quotes use the final slab and return estimated confidence.
- The rail season quote accepts a monthly fare. A CIDCO-applicable single ticket requires an explicit surcharge. Production pricing needs verified station eligibility and pass products.
- Share-auto access requires a feeder flag. Imported GTFS stops default to ordinary access. The prototype tests accessibility and crowding using supplied or simulated attributes. Disruption masks act on the represented stops. Express services need intermediate track geometry to mask bypassed track sections reliably.
- The benchmark uses identical seeded station endpoints, legacy graph data, a synthetic station-centred CSR graph and isolated Node processes. Its latency excludes disruption probes. Rerouting succeeds when a query with a rail option returns a nonempty set after suspension and all returned trips avoid the suspended line. A street-only alternative qualifies. Legacy has no disruption API. Peak RSS includes the benchmark process and its data. Set MMR_ROADS to substitute an actual compiled extract. Results on the synthetic graph measure the implementation on this workload.

## Data references

- Municipal GTFS feed and compatibility archive. [croyla/mumbai-gtfs](https://github.com/croyla/mumbai-gtfs)
- Local OSM PBF input. [BBBike Bombay extract, © OpenStreetMap contributors](https://download.bbbike.org/osm/bbbike/Bombay/)
- Rail class bands and child minimums. [Suburban fare table](https://www.scribd.com/document/990541834/2-Mumbai-Suburban-Fare-Table)
- Station-pair fares. [MMRCL Aqua chart](https://mmrcl.com/static/media/en-fare-chart.3dba173ee80a81094818.png)
- Road fare test anchors. [Auto table](https://www.technospot.in/new-autorickshaw-fare-chart-details-in-mumbai/) and [taxi table](https://www.technospot.in/mumbai-taxi-fare-chart/)
