# TranzMetMMR

Plan multimodal journeys in the Mumbai Metropolitan Region. The React website compares routes, fares and transfers using the [v2 planner API](Backend/api/V2.md).

## Run Anywhere with Docker

Use Docker Desktop in Linux container mode on Windows or macOS (Intel or Apple Silicon), or Docker Engine with Compose v2+ on Linux. From the repository root run

```sh
docker compose up --build
```

Once both services are healthy, open [Explore](http://localhost:5173/explore). The [backend status endpoint](http://localhost:3000/api/v2/disruptions) returns the current disruption events. Nginx serves the web build and forwards same-origin `/api/` requests to `backend:3000`. No host Node installation or environment file is required. Stop with Ctrl+C and run `docker compose down`.

The default image includes station data and a generated timetable. Without a regional road graph the backend logs a startup notice and uses geometric estimates for street legs. Map tiles and online place searches may still require internet access.

### Optional settings

Copy [`.env.example`](.env.example) to `.env` at the repository root to override these Compose defaults.

| Variable | Default | Purpose |
| --- | --- | --- |
| BIND_ADDRESS | 127.0.0.1 | Host interface for both services. Keep local unless the network is trusted. |
| FRONTEND_PORT | 5173 | Published website port |
| BACKEND_PORT | 3000 | Published API port |
| ROAD_GRAPH | ./Backend/data/roads.local.bin | Existing graph file for the roads override only |

The backend listens on `0.0.0.0` inside its container. Compose keeps its internal `PORT` at 3000. For development outside Docker, Vite uses `API_PROXY_TARGET` (default `http://127.0.0.1:3000`) to reach Express.

### Optional regional roads

If you already have a compiled graph, skip generation. Otherwise use Node 24 and a Python virtual environment. Download the [Geofabrik Western Zone extract](https://download.geofabrik.de/asia/india/western-zone/) as `Backend/western.osm.pbf`. Run these commands from `Backend/` with fresh output paths.

```sh
npm ci
python -m pip install osmium
python scripts/extract-region.py western.osm.pbf mmr-roads.osm.pbf railway.json.local
node --max-old-space-size=3200 core/compile-roads.js mmr-roads.osm.pbf data/roads.local.bin
node scripts/audit-network.js data/roads.local.bin
```

See the [network audit and data attribution](Backend/scripts/NETWORK.md). From the repository root, mount the graph read-only without copying it into the image.

```sh
docker compose -f docker-compose.yml -f docker-compose.roads.yml up --build
docker compose -f docker-compose.yml -f docker-compose.roads.yml down
```

### Verify the stack

The smoke test checks SPA navigation, production assets, stations and the 08:30 Umesh Nagar to Indira Gandhi College journey. It compares direct and proxied responses and checks the ₹10 ticket, platforms, exit side and Thane transfer.

```sh
docker compose config
docker compose up --build -d --wait
docker compose ps
docker compose exec -T frontend nginx -t
docker compose run --rm --no-deps -v ./scripts:/smoke:ro backend node /smoke/smoke-docker.cjs http://frontend http://backend:3000
docker compose logs
docker compose down
```

With Node 24 on the host, you can also run `node scripts/smoke-docker.cjs` while the default ports are published. For custom ports pass the website URL followed by the backend URL.
