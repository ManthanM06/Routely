/**
 * ============================================================================
 *               TRANZMETMMR MULTI-MODAL ROUTING ENGINE (router.js)
 * ============================================================================
 * 
 * Hey there, little buddy! Welcome to the train router brain! 🧠🚂
 * 
 * Think of this code as a magical GPS for the Mumbai Suburban Railway.
 * Imagine you have a big toy train set spread across your living room floor.
 * You want to know the absolute best way to travel from your toy sofa (Origin)
 * to your toy TV stand (Destination) using your toy tracks and walking legs.
 * 
 * This file contains the "brain" that solves that puzzle!
 * 
 * ----------------------------------------------------------------------------
 * 🧒 WHAT IS A GRAPH? (HOW GRAPHS ARE INTRODUCED AND USED)
 * ----------------------------------------------------------------------------
 * A graph is just a fancy word for a drawing of DOTS and LINES!
 * - DOTS (Vertices/Nodes): These are the train STATIONS (like Dadar, Thane, Kalyan).
 * - LINES (Edges): These are the train TRACKS connecting the stations.
 * 
 * How we build this in code:
 * 1. In "initGraphEngine()", we take all the stations from `stations.json`
 *    and make them our DOTS. We store them in a Map called `this.graph`.
 * 2. Then, we look at the train schedules in `trains.json`. If a train stops
 *    at station A and then station B, we draw a LINE (Edge) from A to B.
 * 3. Each LINE has special tags:
 *    - "time": How many minutes the train takes to crawl between them (4 mins slow, 7 mins fast).
 *    - "line": Which line this track belongs to (like Central, Western, or Harbour).
 *    - "train_type": Is it a "slow" train stopping everywhere, or a "fast" train zooming past?
 * 
 * Let's write the code block-by-block and explain it like we are eating cookies! 🍪
 */

class MMRMultiModalRouter {
  /**
   * 🛒 THE CONSTRUCTOR: Setting up the Toy Train Set
   * When we initialize our router, we give it our lists of stations and trains.
   */
  constructor(stations, trains) {
    this.stations = stations; // A list of all stations with coordinates and metadata
    this.trains = trains;     // A list of all train schedules and their halt stops
    this.graph = new Map();   // The magical graph map storing our station dots & track lines!
    this.initGraphEngine();   // Put on our hardhat and build the graph tracks! 👷‍♂️🔧
  }

  /**
   * 🏗️ initGraphEngine: Drawing the dots and lines of our toy tracks!
   */
  initGraphEngine() {
    // Step 1: Create the station dots!
    // For every station ID (like "DDR" for Dadar), we put a dot in our graph map.
    Object.keys(this.stations).forEach(id => {
      this.graph.set(id, { 
        nodeInfo: this.stations[id], // Details about this station (e.g. coordinates, name)
        edges: []                    // An empty bucket. We will put track lines leaving this station in here!
      });
    });

    // Step 2: Draw the track lines (Edges) between the station dots!
    // We look at each train service in our schedule.
    this.trains.forEach(train => {
      const halts = train.stations_halted; // The list of stations this train stops at in order!
      
      // We connect station i to station i+1
      for (let i = 0; i < halts.length - 1; i++) {
        const currentHalt = halts[i];
        const nextHalt = halts[i + 1];

        // Ensure both stations exist in our graph before drawing a line between them
        if (this.graph.has(currentHalt) && this.graph.has(nextHalt)) {
          // We assume the cost (duration) for slow and fast trains is equal (4 mins per hop).
          let edgeDuration = 4;
          
          // Add a track line pointing from currentHalt to nextHalt!
          this.graph.get(currentHalt).edges.push({
            to: nextHalt,                        // Destination of this hop
            type: 'train',                       // This is a train track (not walking!)
            train_id: train.train_id,            // ID of this train run
            train_name: train.train_name,        // Name of this train (e.g. CSMT - Kalyan Fast)
            train_type: train.train_type,        // "slow" or "fast"
            line: train.line,                    // e.g. "Central", "Western", "Harbour"
            base_time_mins: edgeDuration,        // Time it takes to ride this hop in minutes
            financial_cost: 5                    // Standard cost weight used in Dijkstra search
          });
        }
      }
    });
  }

  /**
   * 📏 HAVERSINE FORMULA: The Magic Ruler
   * If you look at a globe, the Earth is round like a ball.
   * If you try to measure the distance between two cities with a straight ruler, it will bend!
   * The Haversine formula calculates the true distance between two GPS coordinates
   * on the round surface of the Earth.
   */
  calculateHaversine(lat1, lon1, lat2, lon2) {
    const R = 6371; // The radius of the giant Earth ball in kilometers!
    
    // Convert degrees (like 19.2435°) into radians (what math libraries like)
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    
    // Calculate the curve of the Earth sphere
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    
    return R * c; // Boom! The true distance in kilometers! 🏃‍♂️
  }

  /**
   * 🚗 EX-003: Auto-Rickshaw & Cab Fare Calculator
   * Calculates how many rupees you need to pay for riding on streets!
   */
  calculateStreetFare(distanceKm, durationMins, mode) {
    if (mode === 'walk') {
      return 0; // Walking is free! Zero rupees! 🚶‍♂️💸
    }

    if (mode === 'auto-sharing') {
      // Shared Auto: Flat rate per passenger, usually ₹20 or ₹25 depending on distance!
      // This is a great way to save money when traveling.
      if (distanceKm <= 3) return 20;
      if (distanceKm <= 5) return 25;
      return 30;
    }

    if (mode === 'auto') {
      // Auto-Rickshaw: ₹26 base for the first 1.5 km, and then ₹18 for every extra km!
      if (distanceKm <= 1.5) {
        return 26;
      }
      return 26 + (distanceKm - 1.5) * 18;
    }

    if (mode === 'cab') {
      // Ola / Uber Cab: ₹45 base + ₹10 per km + ₹2 per minute of travel!
      const baseFare = 45 + (distanceKm * 10) + (durationMins * 2);
      // Cabs have dynamic pricing, so we return a range (e.g. ₹220 - ₹280)
      const minFare = Math.max(0, Math.round(baseFare * 0.85));
      const maxFare = Math.round(baseFare * 1.15);
      return { base: baseFare, min: minFare, max: maxFare };
    }

    return 0;
  }

  /**
   * 🎫 Local Train Ticket Fare Calculator
   * Fares on Mumbai Local Trains scale based on distance brackets:
   * - Under 10 km: ₹10
   * - 10 km to 20 km: ₹15
   * - 20 km to 35 km: ₹20
   * - More than 35 km: ₹25
   */
  calculateTrainFare(distanceKm) {
    if (distanceKm <= 10) return 10;
    if (distanceKm <= 20) return 15;
    if (distanceKm <= 35) return 20;
    return 25; // Maximum second class local fare bracket
  }

  /**
   * 🛡️ EX-003 & 500m rule: Decide if we should Walk or Cab/Auto/Share-Auto for a street leg
   */
  getStreetMode(distanceKm, preferWalking, strategy) {
    // Rule: If the distance is extremely short (500 meters or less), always make the user walk!
    // It is silly to wait for a cab just to go 200 meters. 🚶‍♂️
    if (distanceKm <= 0.5) {
      return 'walk';
    }
    
    // Rule: If walking is further than 1.5 km, or if the user dislikes walking (preferWalking = false),
    // we use a vehicle!
    if (distanceKm > 1.5 || !preferWalking) {
      // If the strategy profile is Cheapest, using a sharing auto will significantly reduce price!
      if (strategy === 'Cheapest') {
        return 'auto-sharing';
      }
      // If it is a medium distance (under 5km), we take an Auto. If it is far, we take a Cab!
      return distanceKm <= 5 ? 'auto' : 'cab';
    }

    return 'walk'; // Default is walking!
  }

  /**
   * ✍️ Helper: Explains what street ride to take in plain English!
   */
  getStreetInstruction(mode, destinationName) {
    if (mode === 'walk') {
      return destinationName ? `Walk to ${destinationName}` : 'Walk to your destination';
    }
    if (mode === 'auto-sharing') {
      return destinationName ? `Take Share-Auto to ${destinationName}` : 'Take Share-Auto to your destination';
    }
    if (mode === 'auto') {
      return destinationName ? `Take Auto-Rickshaw to ${destinationName}` : 'Take Auto-Rickshaw to your destination';
    }
    return destinationName ? `Take Cab to ${destinationName}` : 'Take Cab to your destination';
  }

  /**
   * 🌐 OSRM API Caller: Ask the internet map server for directions
   * We talk to router.project-osrm.org to get the street paths.
   * If the internet is down, we make a backup straight-line plan so our code never breaks!
   */
  async fetchExternalOSRMRoute(start, end, profile) {
    // OSRM wants coordinates as (lng, lat) separated by semicolon.
    const endpoint = `http://router.project-osrm.org/route/v1/${profile === 'walk' ? 'foot' : 'driving'}/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
    
    try {
      // Ask the server for the path
      const response = await fetch(endpoint);
      if (!response.ok) {
        throw new Error(`Server failed and returned code ${response.status}`);
      }
      
      const data = await response.json();
      
      if (!data.routes || data.routes.length === 0) {
        throw new Error('No routes found in OSRM response');
      }

      const route = data.routes[0];
      return {
        success: true,
        geometry: route.geometry, // GeoJSON coordinates list showing the path twists and turns
        distance_km: route.distance / 1000, // OSRM gives meters, convert to km
        duration_mins: route.duration / 60, // OSRM gives seconds, convert to minutes
        mode: profile
      };

    } catch (error) {
      // 🚨 BACKUP FALLBACK ROUTING: The Offline Mode!
      // If the OSRM server is sleeping or we have no internet, we draw a straight line.
      // We estimate walking speed at 5 km/h (12 mins per km) and driving speed at 30 km/h (2 mins per km).
      const straightDistance = this.calculateHaversine(start.lat, start.lng, end.lat, end.lng);
      const speedKmh = profile === 'walk' ? 5 : 30;
      const durationMins = (straightDistance / speedKmh) * 60;

      return {
        success: false,
        isFallback: true,
        geometry: {
          type: "LineString",
          coordinates: [[start.lng, start.lat], [end.lng, end.lat]] // Simple straight line
        },
        distance_km: straightDistance,
        duration_mins: durationMins,
        mode: profile
      };
    }
  }

  /**
   * 🗺️ COMPUTE OPTIMAL ROUTE: The Main Entry Point
   * This is what the Express backend calls to solve the routing request!
   */
  async computeOptimalRoute(origin, destination, strategy = 'Fastest', preferWalking = true) {
    // Calculate how far origin and destination are in a straight line
    const directLineDistance = this.calculateHaversine(origin.lat, origin.lng, destination.lat, destination.lng);

    // =========================================================================
    // Edge Case EX-001: Short-Circuit Cutoff (Traveling inside the same neighborhood)
    // If the distance is 2.5 km or less, we skip the train network entirely.
    // =========================================================================
    if (directLineDistance <= 2.5) {
      const mode = this.getStreetMode(directLineDistance, preferWalking, strategy);
      const streetLeg = await this.fetchExternalOSRMRoute(origin, destination, mode);
      
      const fare = this.calculateStreetFare(streetLeg.distance_km, streetLeg.duration_mins, mode);

      return {
        strategy: 'PURE_STREET_FALLBACK',
        total_distance_km: streetLeg.distance_km,
        total_duration_mins: streetLeg.duration_mins,
        total_fare: fare,
        legs: [
          {
            type: 'street',
            mode: mode,
            distance_km: streetLeg.distance_km,
            duration_mins: streetLeg.duration_mins,
            fare: fare,
            instructions: this.getStreetInstruction(mode),
            geometry: streetLeg.geometry
          }
        ]
      };
    }

    // =========================================================================
    // Rail Snapping Route (Origin -> Start Station -> Rail Path -> End Station -> Destination)
    // =========================================================================
    
    // Step 1: Find the closest train stations!
    let startStationCode = null;
    let endStationCode = null;
    let minStartDist = Infinity;
    let minEndDist = Infinity;

    Object.keys(this.stations).forEach(code => {
      const station = this.stations[code];
      
      // Calculate distance from origin to this station
      const distFromStart = this.calculateHaversine(origin.lat, origin.lng, station.coordinates.lat, station.coordinates.lng);
      if (distFromStart < minStartDist) {
        minStartDist = distFromStart;
        startStationCode = code;
      }

      // Calculate distance from destination to this station
      const distFromEnd = this.calculateHaversine(destination.lat, destination.lng, station.coordinates.lat, station.coordinates.lng);
      if (distFromEnd < minEndDist) {
        minEndDist = distFromEnd;
        endStationCode = code;
      }
    });

    const startStation = this.stations[startStationCode];
    const endStation = this.stations[endStationCode];

    // Step 2: Run Dijkstra on the railway graph between snapped stations!
    const railRoute = this.executeMultiCriteriaDijkstra(startStationCode, endStationCode, strategy);

    if (!railRoute) {
      // If we couldn't find a path on the trains, fall back to pure street driving!
      const streetLeg = await this.fetchExternalOSRMRoute(origin, destination, 'cab');
      const fare = this.calculateStreetFare(streetLeg.distance_km, streetLeg.duration_mins, 'cab');
      return {
        strategy: 'NO_RAIL_PATH_FALLBACK',
        total_distance_km: streetLeg.distance_km,
        total_duration_mins: streetLeg.duration_mins,
        total_fare: fare,
        legs: [
          {
            type: 'street',
            mode: 'cab',
            distance_km: streetLeg.distance_km,
            duration_mins: streetLeg.duration_mins,
            fare: fare,
            instructions: 'Take Cab directly to your destination (No rail routes available)',
            geometry: streetLeg.geometry
          }
        ]
      };
    }

    // Step 3: Fetch OSRM coordinates for the street legs on both ends!
    
    // Leg A: Origin -> Start Station
    const modeA = this.getStreetMode(minStartDist, preferWalking, strategy);
    const streetLegA = await this.fetchExternalOSRMRoute(origin, startStation.coordinates, modeA);
    const fareA = this.calculateStreetFare(streetLegA.distance_km, streetLegA.duration_mins, modeA);

    // Leg C: End Station -> Destination
    const modeC = this.getStreetMode(minEndDist, preferWalking, strategy);
    const streetLegC = await this.fetchExternalOSRMRoute(endStation.coordinates, destination, modeC);
    const fareC = this.calculateStreetFare(streetLegC.distance_km, streetLegC.duration_mins, modeC);

    // Step 4: Calculate Rail Ticket Fare!
    // We compute the total straight distance traversed by train to index fare brackets.
    let totalRailDistance = 0;
    for (let i = 0; i < railRoute.stops.length - 1; i++) {
      const s1 = this.stations[railRoute.stops[i]];
      const s2 = this.stations[railRoute.stops[i+1]];
      totalRailDistance += this.calculateHaversine(
        s1.coordinates.lat, s1.coordinates.lng,
        s2.coordinates.lat, s2.coordinates.lng
      );
    }
    const railTicketPrice = this.calculateTrainFare(totalRailDistance);

    // Assemble the list of legs
    const legs = [];

    // Add first street leg
    legs.push({
      type: 'street',
      mode: modeA,
      distance_km: streetLegA.distance_km,
      duration_mins: streetLegA.duration_mins,
      fare: fareA,
      instructions: this.getStreetInstruction(modeA, `${startStation.name} Station`),
      geometry: streetLegA.geometry
    });

    // Add train legs grouped by train runs to show nice boarding instructions!
    railRoute.legs.forEach(rLeg => {
      // Draw straight line segments between stations for rail geometry
      const railCoords = rLeg.stops.map(code => [this.stations[code].coordinates.lng, this.stations[code].coordinates.lat]);
      
      legs.push({
        type: 'rail',
        train_name: rLeg.train_name,
        line: rLeg.line,
        train_type: rLeg.train_type,
        distance_km: rLeg.distance_km,
        duration_mins: rLeg.duration_mins,
        fare: railTicketPrice, // Shared rail fare
        instructions: `Board ${rLeg.train_name} (${rLeg.train_type}) at ${this.stations[rLeg.start_station].name}. Ride ${rLeg.stops.length - 1} stops. Disembark at ${this.stations[rLeg.end_station].name}.`,
        geometry: {
          type: "LineString",
          coordinates: railCoords
        },
        stops: rLeg.stops.map(code => ({
          id: code,
          name: this.stations[code].name
        }))
      });
    });

    // Add final street leg
    legs.push({
      type: 'street',
      mode: modeC,
      distance_km: streetLegC.distance_km,
      duration_mins: streetLegC.duration_mins,
      fare: fareC,
      instructions: this.getStreetInstruction(modeC, 'your destination'),
      geometry: streetLegC.geometry
    });

    // Step 5: Sum up totals!
    const totalDistance = streetLegA.distance_km + totalRailDistance + streetLegC.distance_km;
    const totalDuration = streetLegA.duration_mins + railRoute.duration_mins + streetLegC.duration_mins;

    // Create a aggregated fare object summing up individual leg fares
    let totalFareText = "";
    let baseFareNum = railTicketPrice;

    if (modeA === 'cab' || modeC === 'cab') {
      // If any leg uses a cab, we have a dynamic range!
      let minCombined = railTicketPrice;
      let maxCombined = railTicketPrice;

      if (modeA === 'cab') {
        minCombined += fareA.min;
        maxCombined += fareA.max;
        baseFareNum += fareA.base;
      } else {
        minCombined += fareA;
        maxCombined += fareA;
        baseFareNum += fareA;
      }

      if (modeC === 'cab') {
        minCombined += fareC.min;
        maxCombined += fareC.max;
        baseFareNum += fareC.base;
      } else {
        minCombined += fareC;
        maxCombined += fareC;
        baseFareNum += fareC;
      }

      totalFareText = `₹${minCombined} - ₹${maxCombined} (Incl. Local Train ticket & Cab fare)`;
    } else {
      // Pure fixed fare (Train + Walk + Auto/Share-Auto)
      const fixedTotal = railTicketPrice + (typeof fareA === 'number' ? fareA : fareA.base) + (typeof fareC === 'number' ? fareC : fareC.base);
      
      let modesUsed = ["Local Train"];
      if (modeA === 'auto' || modeC === 'auto') modesUsed.push("Auto-Rickshaw");
      if (modeA === 'auto-sharing' || modeC === 'auto-sharing') modesUsed.push("Share-Auto");
      
      totalFareText = `₹${fixedTotal} (Incl. ${modesUsed.join(" & ")})`;
      baseFareNum = fixedTotal;
    }

    // Filter out any street legs where distance is essentially 0 (e.g. starting/ending exactly at the station)
    const finalLegs = legs.filter(leg => !(leg.type === 'street' && leg.distance_km < 0.01));

    return {
      strategy: strategy,
      total_distance_km: totalDistance,
      total_duration_mins: totalDuration,
      total_fare_display: totalFareText,
      total_fare_base: baseFareNum,
      legs: finalLegs.length > 0 ? finalLegs : legs
    };
  }

  /**
   * 🤖 MULTI-CRITERIA DIJKSTRA SOLVER
   * 
   * This is our little robot that explores all train paths!
   * 
   * ----------------------------------------------------------------------------
   * 🧭 HOW IT WORKS (DRY RUN EXAMPLE):
   * ----------------------------------------------------------------------------
   * Let's say we want to go from Kalyan (KY) to Kurla (CLA) on FAST strategy.
   * 1. Start: Our robot stands at "KY". It adds its starting state to its notes:
   *    State: (Station: "KY", TrainType: null, Line: null) -> cost = 0.
   * 2. Exploration:
   *    - It looks at all train tracks leaving Kalyan.
    *    - It sees a track for "CSMT - Kalyan Fast" leaving for Dombivli ("DI").
    *      - The robot checks: "Is DI a valid fast station?" Yes, DI's fast_train_stops is "yes".
    *      - Since we assume the cost (duration) for fast and slow trains is equal, time is 4 mins.
    *      - The cost to reach DI becomes: 4 mins * 1.0 (wTime) + 5 * 1.0 (wCost) = 9.
    *      - The robot adds state: (Station: "DI", TrainType: "fast", Line: "Central") -> cost = 9 to its list.
    *    - It also sees a slow train heading to Thakurli ("THK").
    *      - The robot checks: time is 4 mins.
    *      - Cost is: 4 * 1.0 (wTime) + 5 * 1.0 (wCost) = 9.
    *      - The robot adds state: (Station: "THK", TrainType: "slow", Line: "Central") -> cost = 9.
   * 3. Selection: The robot picks the lowest-cost option in its queue and continues exploring!
   *    - If it visits "THK" (slow), it can continue on a slow train to Dombivli.
   *    - If it visits "DI" (fast), it can zoom directly to Thane ("TNA") bypassing Thakurli, Diva, etc.!
   * 4. Interchange Check: If the robot is at Kurla ("CLA") on the "Central" line, and wants to switch
   *    to a Harbour line train to Vashi, it notices: "Oh! The new train line is Harbour, but I arrived on Central!"
   *    - It adds the Interchange friction penalty +25 (if on Comfort mode) and adds a 5-minute transfer delay.
   *    This guides the robot to stay on the same line if possible!
   */
  executeMultiCriteriaDijkstra(startStation, endStation, strategy) {
    // Strategic weighting parameters from SRS
    const weightProfiles = {
      Fastest: { wTime: 1.0, wCost: 1.0, wWalk: 1.0, pInterchange: 0 },
      Cheapest: { wTime: 0.5, wCost: 5.0, wWalk: 1.0, pInterchange: 0 },
      Comfort: { wTime: 1.0, wCost: 1.0, wWalk: 1.0, pInterchange: 25.0 },
      MinWalking: { wTime: 1.0, wCost: 1.0, wWalk: 4.0, pInterchange: 0 }
    };

    const params = weightProfiles[strategy] || weightProfiles.Fastest;

    // Helper function to create a unique lookup string for our notes
    const stateKey = (stationId, trainId, line, trainType) => {
      return `${stationId}:${trainId || 'null'}:${line || 'null'}:${trainType || 'null'}`;
    };

    // A priority queue to keep track of which paths to explore first.
    // We always pick the path with the smallest composite cost!
    const queue = [];
    
    // A map to store the cheapest cost found to reach each state
    const minCosts = new Map();
    
    // A map to remember the parent state for each state, so we can trace our route backwards at the end
    const parents = new Map();

    // Start state: We are at the start station, not on any train yet!
    const startState = {
      stationId: startStation,
      trainId: null,
      line: null,
      trainType: null
    };

    const startKey = stateKey(startStation, null, null, null);
    minCosts.set(startKey, 0);
    queue.push({ state: startState, cost: 0 });

    let destinationReachedState = null;

    // Keep exploring until there are no paths left to look at!
    while (queue.length > 0) {
      // Sort the queue so the lowest cost state is at the front (Dijkstra priority!)
      queue.sort((a, b) => a.cost - b.cost);
      const current = queue.shift();

      const { state: currState, cost: currCost } = current;
      const currKey = stateKey(currState.stationId, currState.trainId, currState.line, currState.trainType);

      // If we found a cheaper way to this state in the meantime, ignore this older path!
      if (currCost > minCosts.get(currKey)) {
        continue;
      }

      // Did we reach the destination station? Yay! 🎉
      if (currState.stationId === endStation) {
        destinationReachedState = currState;
        break; // Stop Dijkstra! We found the optimal route!
      }

      const stationData = this.graph.get(currState.stationId);
      if (!stationData) continue;

      // Look at all track lines leaving the current station
      for (const edge of stationData.edges) {
        
        // 🚨 EX-002 Fast Halt Bypass Assertion Rule:
        // If boarding a FAST train, the next station MUST support fast train stops!
        // If not, this train does not stop there. We skip this edge.
        if (edge.train_type === 'fast') {
          const nextStationInfo = this.stations[edge.to];
          if (!nextStationInfo || nextStationInfo.fast_train_stops !== 'yes') {
            continue; // Bypassed station! Move to next edge.
          }
        }

        // Calculate transfer penalties
        let transferTimePenalty = 0;
        let interchangePenalty = 0;

        // If we change trains (different train run ID)
        if (currState.trainId !== null && currState.trainId !== edge.train_id) {
          // Increase penalty to prevent unnecessary micro-interchanges (e.g. slow-to-fast switches)
          transferTimePenalty = currState.line === edge.line ? 10 : 12;
          
          // And if the train line changes too:
          if (currState.line !== edge.line) {
            interchangePenalty = params.pInterchange; // Friction penalty (e.g. +25 on Comfort strategy)
          }
        }

        // Calculate travel time and money cost
        const Te = edge.base_time_mins + transferTimePenalty;
        const Me = edge.financial_cost;
        const De = 0; // No street walking inside Dijkstra!

        // Apply SRS composite edge weight formula!
        // C(e) = (W_time * Te) + (W_cost * Me) + P_interchange + (W_walk * De)
        const edgeCompositeCost = (params.wTime * Te) + (params.wCost * Me) + interchangePenalty + (params.wWalk * De);
        const nextCost = currCost + edgeCompositeCost;

        // Next state tuple
        const nextState = {
          stationId: edge.to,
          trainId: edge.train_id,
          line: edge.line,
          trainType: edge.train_type
        };

        const nextKey = stateKey(nextState.stationId, nextState.trainId, nextState.line, nextState.trainType);

        // If this is the first time we reach this state, or if it is cheaper than what we found before:
        if (!minCosts.has(nextKey) || nextCost < minCosts.get(nextKey)) {
          minCosts.set(nextKey, nextCost);
          parents.set(nextKey, { state: currState, edge: edge });
          queue.push({ state: nextState, cost: nextCost });
        }
      }
    }

    // If we couldn't find any path to the end station, return null
    if (!destinationReachedState) {
      return null;
    }

    // =========================================================================
    // Reconstruct the path backwards from destination to start station!
    // =========================================================================
    const pathStops = [];
    const pathEdges = [];
    let loopState = destinationReachedState;

    while (loopState) {
      pathStops.unshift(loopState.stationId);
      const parentInfo = parents.get(stateKey(loopState.stationId, loopState.trainId, loopState.line, loopState.trainType));
      
      if (parentInfo) {
        pathEdges.unshift(parentInfo.edge);
        loopState = parentInfo.state;
      } else {
        loopState = null; // Reached start station node!
      }
    }

    // =========================================================================
    // Group consecutive edges by the train service they belong to!
    // If you ride the same train from Dadar to Thane, we want to show it as a single leg
    // rather than listing each intermediate stop as a separate step!
    // =========================================================================
    const legs = [];
    let currentLeg = null;

    for (let i = 0; i < pathEdges.length; i++) {
      const edge = pathEdges[i];
      const fromStation = pathStops[i];

      // If we change train runs, we start a new leg!
      if (!currentLeg || currentLeg.train_id !== edge.train_id) {
        if (currentLeg) {
          legs.push(currentLeg);
        }
        currentLeg = {
          train_id: edge.train_id,
          train_name: edge.train_name,
          train_type: edge.train_type,
          line: edge.line,
          start_station: fromStation,
          end_station: edge.to,
          stops: [fromStation, edge.to],
          distance_km: 0,
          duration_mins: 0
        };
      } else {
        currentLeg.stops.push(edge.to);
        currentLeg.end_station = edge.to;
      }

      // Calculate straight line distance for this hop
      const s1 = this.stations[fromStation];
      const s2 = this.stations[edge.to];
      const hopDist = this.calculateHaversine(
        s1.coordinates.lat, s1.coordinates.lng,
        s2.coordinates.lat, s2.coordinates.lng
      );

      currentLeg.distance_km += hopDist;
      currentLeg.duration_mins += edge.base_time_mins;
    }

    if (currentLeg) {
      legs.push(currentLeg);
    }

    // Calculate total duration for this rail journey
    const totalDuration = legs.reduce((sum, leg) => sum + leg.duration_mins, 0);

    return {
      stops: pathStops,
      legs: legs,
      duration_mins: totalDuration
    };
  }
}

module.exports = MMRMultiModalRouter;
