/* global __dirname */
// Dedicated simulation process. Never replace the primary planner's event list.
const fs = require('node:fs');
const path = require('node:path');
const env = path.resolve(__dirname, '../../Backend/.env.local');
if (fs.existsSync(env)) process.loadEnvFile(env);
const app = require('../../Backend/index');
const port = Number(process.env.FLOOD_PORT || 3001);
const server = app.listen(port, '0.0.0.0', async () => {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/api/v2/disruptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: [
          { type: 'flood', line: 'Central', stops: ['SIN', 'CLA'], depthMm: 80, start: 0, end: 172800 },
        ],
      }),
    });
    if (!res.ok) throw Error('Unable to initialize simulation');
    console.log('80 mm Sion/Kurla simulator ready on port ' + port);
  } catch (error) {
    console.error(error);
    server.close();
    process.exitCode = 1;
  }
});
