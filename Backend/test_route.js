const stations = require('./data/stations.json');
const trains = require('./data/trains.json');
const MMRMultiModalRouter = require('./router');

// Initialize our magical routing engine!
const router = new MMRMultiModalRouter(stations, trains);

// Helper to log test case titles beautifully
function logHeader(title) {
  console.log('\n' + '='.repeat(80));
  console.log(`🔍 TEST CASE: ${title}`);
  console.log('='.repeat(80));
}

// Helper to format output in a clean, human-readable layout
function printRouteSummary(result) {
  if (!result) {
    console.log('❌ No route found!');
    return;
  }
  
  console.log(`Strategy:      ${result.strategy}`);
  console.log(`Total Dist:    ${result.total_distance_km.toFixed(2)} km`);
  console.log(`Total Time:    ${result.total_duration_mins.toFixed(1)} mins`);
  console.log(`Total Fare:    ${result.total_fare_display || '₹' + result.total_fare}`);
  console.log('\nLegs breakdown:');
  
  result.legs.forEach((leg, index) => {
    console.log(`  [Leg ${index + 1}] ${leg.type.toUpperCase()} (${leg.mode || leg.train_name})`);
    console.log(`        Dist: ${leg.distance_km.toFixed(2)} km | Time: ${leg.duration_mins.toFixed(1)} mins | Fare: ₹${typeof leg.fare === 'object' ? leg.fare.base : leg.fare}`);
    console.log(`        Instructions: "${leg.instructions}"`);
    if (leg.stops) {
      console.log(`        Stops: ${leg.stops.map(s => s.name).join(' ➡️ ')}`);
    }
  });
}

async function runTests() {
  // =========================================================================
  // 1. TEST CASE: EX-001 Spatial Short-Circuit Cutoff (< 2.5 km)
  // Origin: Dombivli Station (19.2184, 73.0867)
  // Destination: Thakurli Station (19.2241, 73.0998)
  // Straight line distance is ~1.5 km.
  // Expected: Pure street routing (walk), no train snapping.
  // =========================================================================
  logHeader('EX-001 Spatial Short-Circuit Cutoff (Dombivli to Thakurli under 2.5km)');
  const res1 = await router.computeOptimalRoute(
    { lat: 19.2184, lng: 73.0867 }, // Dombivli
    { lat: 19.2241, lng: 73.0998 }, // Thakurli
    'Fastest',
    true // Prefer walking
  );
  printRouteSummary(res1);


  // =========================================================================
  // 2. TEST CASE: EX-002 Fast vs Slow Halt Bypass
  // Origin: Kalyan Station (19.2435, 73.1354)
  // Destination: Thakurli Station (19.2241, 73.0998)
  // Straight line distance is ~3.8 km.
  // Expected: Snaps to rail. Fast trains bypass Thakurli, so it must choose a SLOW train.
  // =========================================================================
  logHeader('EX-002 Fast vs Slow Halt Bypass (Kalyan to Thakurli - Fast skips THK)');
  const res2 = await router.computeOptimalRoute(
    { lat: 19.2435, lng: 73.1354 }, // Kalyan
    { lat: 19.2241, lng: 73.0998 }, // Thakurli
    'Fastest',
    true // Prefer walking
  );
  printRouteSummary(res2);


  // =========================================================================
  // 3. TEST CASE: Dadar Line Interchange & Comfort Strategy
  // Origin: Kalyan Station (19.2435, 73.1354)
  // Destination: Andheri Station (19.1197, 72.8464)
  // Expected: Snaps to rail. Requires transferring lines from Central to Western at Dadar.
  // We compare "Fastest" strategy vs "Comfort" strategy (interchange friction +25).
  // =========================================================================
  logHeader('Dadar Interchange - Fastest Strategy');
  const res3A = await router.computeOptimalRoute(
    { lat: 19.2435, lng: 73.1354 }, // Kalyan
    { lat: 19.1197, lng: 72.8464 }, // Andheri
    'Fastest',
    true
  );
  printRouteSummary(res3A);

  logHeader('Dadar Interchange - Comfort Strategy (Minimizes/Penalizes switching lines)');
  const res3B = await router.computeOptimalRoute(
    { lat: 19.2435, lng: 73.1354 }, // Kalyan
    { lat: 19.1197, lng: 72.8464 }, // Andheri
    'Comfort',
    true
  );
  printRouteSummary(res3B);


  // =========================================================================
  // 4. TEST CASE: EX-003 Walking Exhaustion Shield (> 1.5 km) & Shared Auto
  // Origin: Khadavli outskirts (19.3494, 73.2800) (~2.2 km from Khadavli station)
  // Destination: Asangaon Station (19.4414, 73.3084)
  // We compare:
  // - Fastest Strategy + preferWalking = false (should use private auto)
  // - Cheapest Strategy + preferWalking = false (should use shared auto)
  // - Fastest Strategy + preferWalking = true (should trigger walk shield since 2.2km > 1.5km, forcing auto)
  // =========================================================================
  logHeader('EX-003 Walk Exhaustion - Fastest Strategy (preferWalking = false)');
  const res4A = await router.computeOptimalRoute(
    { lat: 19.3494, lng: 73.2800 }, // Khadavli outskirts
    { lat: 19.4414, lng: 73.3084 }, // Asangaon Station
    'Fastest',
    false
  );
  printRouteSummary(res4A);

  logHeader('EX-003 Walk Exhaustion - Cheapest Strategy (preferWalking = false, triggers Share-Auto)');
  const res4B = await router.computeOptimalRoute(
    { lat: 19.3494, lng: 73.2800 }, // Khadavli outskirts
    { lat: 19.4414, lng: 73.3084 }, // Asangaon Station
    'Cheapest',
    false
  );
  printRouteSummary(res4B);

  logHeader('EX-003 Walk Exhaustion - Fastest Strategy (preferWalking = true, but distance > 1.5km forces vehicle)');
  const res4C = await router.computeOptimalRoute(
    { lat: 19.3494, lng: 73.2800 }, // Khadavli outskirts
    { lat: 19.4414, lng: 73.3084 }, // Asangaon Station
    'Fastest',
    true
  );
  printRouteSummary(res4C);


  // =========================================================================
  // 5. TEST CASE: 500m Walk Rule & Zero-Distance Leg Filtering
  // Origin: Dombivli Station outskirts (19.2184, 73.0890) (~250 meters away)
  // Destination: Dadar Station (19.0178, 72.8431)
  // - Total distance is > 2.5 km (so it snaps to rail).
  // - Leg 1 (Dombivli outskirts -> Dombivli Station) is ~250m. Since it is <= 500m,
  //   it should be forced to walk even if preferWalking = false.
  // - Leg 3 (Dadar Station -> Dadar Station coordinate) is 0m. It should be filtered out.
  // =========================================================================
  logHeader('500m Rule & Zero-Distance Leg Filtering (Dombivli outskirts to Dadar)');
  const res5 = await router.computeOptimalRoute(
    { lat: 19.2184, lng: 73.0890 }, // Dombivli outskirts (~250m away from Dombivli Station)
    { lat: 19.0178, lng: 72.8431 }, // Dadar Station (exact coordinate)
    'Fastest',
    false // Hates walking, but 250m is under 500m limit so Leg 1 is forced walk
  );
  printRouteSummary(res5);

  for (const strategy of ['Fastest', 'Cheapest', 'Comfort', 'MinWalking']) {
    logHeader(`EX-DEBUG: Dombivli to Thane (${strategy})`);
    const resDebug = await router.computeOptimalRoute(
      { lat: 19.2184, lng: 73.0867 }, // Dombivli Station
      { lat: 19.1860, lng: 72.9759 }, // Thane Station
      strategy,
      true
    );
    printRouteSummary(resDebug);
  }

  console.log('\n✨ All tests completed!');
}

runTests();
