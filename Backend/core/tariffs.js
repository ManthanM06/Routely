const tariffs = require('../config/tariffs.mmr.2026.json');

function meteredFare({ mode, distanceKm, localHour, idleMinutes = 0, ac = false }) {
  const meter = tariffs.meter;
  if (!['taxi', 'auto'].includes(mode) || (mode === 'auto' && ac)) {
    throw new RangeError('Unsupported meter class');
  }
  if (![distanceKm, idleMinutes, localHour].every(n => Number.isFinite(n) && n >= 0) || localHour >= 24) {
    throw new RangeError('Invalid meter inputs');
  }
  const rate = meter[mode];
  const dayFare = Math.max(rate.minimum, Math.round(distanceKm * rate.perKm));
  const waiting = idleMinutes * rate.perKm * meter.waitingRateFraction;
  const night = localHour >= meter.nightStartHour && localHour < meter.nightEndHour;
  return Math.round((dayFare + waiting) * (ac ? meter.acMultiplier : 1) * (night ? meter.nightMultiplier : 1));
}

module.exports = { meteredFare };

function bestFare({ distanceKm, ac = false, concession = false, outerToll = false }) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new RangeError('Invalid distance');
  const rules = tariffs.best;
  const index = ac ? 3 : 1;
  const slab = rules.slabs.find(([upperKm]) => distanceKm <= upperKm);
  let fare;
  if (slab) {
    fare = slab[index + Number(concession)];
  } else {
    const last = rules.slabs.at(-1);
    const extra = Math.ceil((distanceKm - last[0]) / rules.extraKm);
    const adult = last[index] + extra * rules.extraFare;
    fare = concession ? adult * rules.concessionFractionBeyond : adult;
  }
  return { fare: fare + (outerToll ? rules.outerToll : 0), fareConfidence: 'official' };
}

module.exports.bestFare = bestFare;

function railFare({ distanceKm, travelClass = 'second', child = false, digital = false,
  cidcoApplicable = false, cidcoSurcharge }) {
  const rules = tariffs.rail;
  const column = rules.classes.indexOf(travelClass);
  const slab = Math.max(0, Math.ceil(distanceKm / rules.slabKm) - 1);
  const row = rules.fares[Math.min(slab,rules.fares.length-1)];
  if (!Number.isFinite(distanceKm) || distanceKm < 0 || !row || column < 0) throw new RangeError('Outside rail table');
  if (cidcoApplicable && !(Number.isFinite(cidcoSurcharge) && cidcoSurcharge >= 0)) throw new RangeError('CIDCO surcharge required');
  const base = row[column];
  const ticket = child ? Math.max(rules.fares[0][column], base * rules.childFraction) : base;
  const gross = ticket + (cidcoApplicable ? cidcoSurcharge : 0);
  return { fare: Math.round(gross * (digital ? 1 - rules.digitalDiscount : 1) * 100) / 100, cidcoApplicable, fareConfidence: slab >= rules.fares.length ? "estimated" : "official" };
}

function seasonFare({ monthlyFare, period, student = false }) {
  const rules = tariffs.rail;
  if (!Number.isFinite(monthlyFare) || monthlyFare < 0 || !Object.hasOwn(rules.months, period)) throw new RangeError('Invalid season ticket');
  const discount = student && ['MST', 'QST'].includes(period) ? rules.studentFraction : 1;
  const fare = Math.ceil(monthlyFare * rules.seasonMultipliers[period] * discount / rules.roundSeasonTo) * rules.roundSeasonTo;
  return { fare, perRide: fare / (rules.ridesPerMonth * rules.months[period]) };
}
Object.assign(module.exports, { railFare, seasonFare });

function shareAutoFare({ distanceKm, corridorActive, autoAllowed }) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new RangeError('Invalid distance');
  if (!corridorActive || !autoAllowed) return null;
  const rate = tariffs.meter.auto;
  return Math.round(Math.max(rate.minimum, distanceKm * rate.perKm) * tariffs.shareAuto.uplift / tariffs.shareAuto.seats);
}

function aggregatorFare({ distanceKm, localHour, tier = 0, surge = 1, convenienceMultiplier = 1 }) {
  const rules = tariffs.aggregator;
  const meter = meteredFare({mode:'taxi', distanceKm, localHour});
  if (!Number.isInteger(tier) || !rules.tiers[tier] || ![surge, convenienceMultiplier].every(Number.isFinite)) throw new RangeError('Invalid aggregator inputs');
  const base = Math.max(rules.minimumKm, distanceKm) * tariffs.meter.taxi.perKm * rules.tiers[tier];
  const quote = (factor, share) => {
    const paise = factor === rules.minSurge ? Math.ceil(base * factor * 100 - 1e-8) : Math.floor(base * factor * 100 + 1e-8);
    return {fare:paise / 100, driverAmount:Math.ceil(paise * share - 1e-8) / 100};
  };
  const surgeModel = quote(Math.max(rules.minSurge, Math.min(rules.maxSurge, surge)), rules.surgeDriverShare);
  const convenienceModel = quote(Math.max(1, Math.min(rules.maxConvenience, convenienceMultiplier)), rules.convenienceDriverShare);
  return {base, surgeModel, convenienceModel, meteredTaxi:meter, meteredTaxiCheaper:surgeModel.fare > meter};
}

function metroFare({line, distanceKm, from, to, pwd = false}) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new RangeError('Invalid distance');
  const rules = tariffs.metro;
  let fareConfidence = 'official';
  let base;
  if (line === '3') {
    const origin = rules.aqua.stations.indexOf(from);
    const destination = rules.aqua.stations.indexOf(to);
    if (origin < 0 || destination < 0) throw new RangeError('Unknown Aqua station');
    base = rules.aqua.fares[origin][destination];
  } else {
    const key = ['2A','7','9','2B'].includes(line) ? 'mmrda' : {'1':'line1','NM1':'navi'}[line];
    if (!key) throw new RangeError('Unknown metro line');
    if (key !== 'mmrda') fareConfidence = 'estimated';
    base = rules[key].find(([max]) => max === null || distanceKm <= max)[1];
  }
  return {fare:base * (pwd ? rules.pwdFactor : 1), fareConfidence};
}
Object.assign(module.exports, {shareAutoFare, aggregatorFare, metroFare});

function busFare({operator, pass, ...trip}) {
  if (operator === 'BEST') {
    if (!pass) return bestFare(trip);
    if (!Object.hasOwn(tariffs.best.passes, pass)) throw new RangeError('Unknown BEST pass');
    return {fare:tariffs.best.passes[pass], fareConfidence:'official'};
  }
  const rule = tariffs.satelliteBus[operator];
  if (!rule || pass || trip.ac || trip.concession) throw new RangeError('Unsupported satellite fare');
  const km = trip.distanceKm;
  if (!Number.isFinite(km) || km < 0) throw new RangeError('Invalid distance');
  const entry = rule.slabs.find(([limit]) => km <= limit);
  const [limit, base] = rule.slabs.at(-1);
  return {fare:entry ? entry[1] : base + Math.ceil((km-limit)/rule.extraKm)*rule.extraFare, fareConfidence:'estimated'};
}

module.exports.busFare = busFare;
