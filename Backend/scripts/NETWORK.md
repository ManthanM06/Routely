# MMR network audit

Station reference points and track lengths are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [Geofabrik Western Zone](https://download.geofabrik.de/asia/india/western-zone/) snapshot 261211 (MD5 0253a53154d74ca5eb2f2d1255ceaa45). Node IDs (or way IDs for records marked way, using the mean of the boundary points) in station-reference.json can be inspected at https://www.openstreetmap.org/node/ID or https://www.openstreetmap.org/way/ID. Points are station centres, not surveyed entrances.

From Backend with Node 24 and Python osmium installed, supply the downloaded input as western.osm.pbf.

```sh
python3 scripts/extract-region.py western.osm.pbf /tmp/mmr-roads.osm.pbf /tmp/railway.json
python3 scripts/reference-stations.py /tmp/railway.json
python3 scripts/measure-track.py western.osm.pbf
node --max-old-space-size=3200 core/compile-roads.js /tmp/mmr-roads.osm.pbf data/roads.local.bin
node scripts/audit-network.js data/roads.local.bin
printf 'MMR_ROADS=%s/data/roads.local.bin\n' "$PWD" >> .env.local
```

Review mismatches manually before updating stations.json. The audit rejects missing references, offsets above 150 m, missing inbound/outbound pedestrian access to the largest road component, and implausible link geometry or commercial speeds. Walking edges are bidirectional. Motor networks use weak connectivity plus a directed path check at query time. The graph is a generated local file excluded from git.

Track distances are estimates from shortest connected rail paths, with explicit corridor calibrations for Dombivli–Thane and Thane–Ghansoli. Other missing links use the local stopping pattern or a 1.08 straight-line multiplier. Times include dwell and model short-link acceleration. The plausibility check is not timetable certification.

## Model day

The default v2 timetable repeats the bundled stopping patterns. services.json gives window boundaries in local minutes, then headways in minutes [off-peak, peak, optional offset]. Windows govern departures from the first stop. Two Trans-Harbour branches alternate at eight-minute peak intervals. Same-stop changes require three minutes. The roster includes an estimated Ghatkopar–Andheri Line 1 connection and illustrative shared-auto catchments. Feeder prices assume immediate availability. No municipal feed is bundled. Set includeGenerated to true in a compile-timetable.js feeds manifest to add namespaced compiled feeds to the model, then set MMR_TIMETABLE to the output file.

Frequency references include [Western](https://mumbaimetro.info/local-trains/western/timetable) and [Harbour](https://mumbaimetro.info/local-trains/harbour/timetable) summaries. Central and Trans-Harbour use project peak targets. These are generated services, not operator departures. The v1 roster stays unchanged.
