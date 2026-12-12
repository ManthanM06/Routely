if (require.main === module) {
  const localEnv = require("node:path").join(__dirname, ".env.local");
  if (require("node:fs").existsSync(localEnv)) process.loadEnvFile(localEnv);
}
const express = require('express');
const app = express();

const stations = require('./data/stations.json');
const trains = require('./data/trains.json');
const MMRMultiModalRouter = require('./router');

const port = Number(process.env.PORT || 3000);

// Initialize the routing engine
const router = new MMRMultiModalRouter(stations, trains);

// Parse JSON request bodies
app.use(express.json());

// Custom CORS middleware to allow the React frontend to communicate with us
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Hello world test endpoint
app.get("/", (req, res) => {
  res.send("TranzMetMMR Backend is live! 🚂");
});

// GET /api/stations - Returns all stations data with coordinates for the map
app.get(["/api/stations","/api/v1/stations"], (req, res) => {
  res.json(stations);
});

// Keep branch geometry in train order, including shared interchange stations.
const corridors = new Map();
for (const train of trains) {
  if (train.train_type !== 'slow') continue;
  const stops = train.stations_halted.filter(id => stations[id]);
  const key = [train.line, ...stops.slice().sort()].join('/');
  corridors.set(key, { line: train.line, stops });
}
app.get('/api/corridors', (_, res) => res.json([...corridors.values()]));

function validPoint(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lng) && Math.abs(point.lng) <= 180;
}

// POST /api/route - Computes the optimal multi-modal route
app.post(["/api/route","/api/v1/route"], async (req, res) => {
  const { origin, destination, strategy, preferWalking } = req.body ?? {};

  if (!validPoint(origin) || !validPoint(destination)) {
    return res.status(400).json({ error: "Origin and Destination coordinates (lat and lng) are required." });
  }

  try {
    const routeResult = await router.computeOptimalRoute(origin, destination, strategy, preferWalking);
    res.json(routeResult);
  } catch (error) {
    if (error.cause === 'NO_ROAD_PATH') {
      return res.status(422).json({error: 'No connected road path. Move the pins to nearby streets or select station names.'});
    }
    console.error("Routing calculation failed:", error);
    res.status(500).json({ error: "Internal server routing failure: " + error.message });
  }
});

const { fullDay } = require('./core/day');
const { SpatialIndex } = require('./core/roads');
const fs = require('node:fs');
const table = process.env.MMR_TIMETABLE
  ? require('node:v8').deserialize(fs.readFileSync(process.env.MMR_TIMETABLE))
  : fullDay(stations,trains);
if (!table.index) table.index = new SpatialIndex(table.stops);
app.use('/api/v2',require('./api/v2')(table,router.roads));
module.exports = app;
if (require.main === module) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  app.listen(port, '0.0.0.0', () => console.log(`Planner listening on 0.0.0.0:${port}`));
}
