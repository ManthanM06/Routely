const express = require('express');
const app = express();

const stations = require('./data/stations.json');
const trains = require('./data/trains.json');
const MMRMultiModalRouter = require('./router');

const port = 3000;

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

// POST /api/route - Computes the optimal multi-modal route
app.post(["/api/route","/api/v1/route"], async (req, res) => {
  const { origin, destination, strategy, preferWalking } = req.body;

  if (!origin || !origin.lat || !origin.lng || !destination || !destination.lat || !destination.lng) {
    return res.status(400).json({ error: "Origin and Destination coordinates (lat and lng) are required." });
  }

  try {
    const routeResult = await router.computeOptimalRoute(origin, destination, strategy, preferWalking);
    res.json(routeResult);
  } catch (error) {
    console.error("Routing calculation failed:", error);
    res.status(500).json({ error: "Internal server routing failure: " + error.message });
  }
});

const { legacySchedule } = require('./core/timetable');
const { SpatialIndex } = require('./core/roads');
const fs = require('node:fs');
const table = process.env.MMR_TIMETABLE
  ? require('node:v8').deserialize(fs.readFileSync(process.env.MMR_TIMETABLE))
  : legacySchedule(stations,trains);
if (!table.index) table.index = new SpatialIndex(table.stops);
app.use('/api/v2',require('./api/v2')(table,router.roads));
module.exports = app;
if (require.main === module) app.listen(port, () => {
  console.log(`Server running on port: ${port}`);
  console.log(`http://localhost:${port}`);
});