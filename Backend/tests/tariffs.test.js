const test = require('node:test');
const assert = require('node:assert/strict');
const { meteredFare } = require('../core/tariffs');

const distances = [1.5, 2, 2.5, 3, 4, 5, 8, 10, 15];
const meters = [
  ['auto', [27,36,46,55,73,91,146,182,273], [34,45,58,69,91,114,183,228,341]],
  ['taxi', [33,44,55,66,88,110,175,219,329], [41,55,69,83,110,138,219,274,411]]
];
for (const [mode, day, night] of meters) {
  test(mode + ' fare at the two night-window boundaries', () => {
    for (const [localHour, expected] of [[0, night], [5, day]]) {
      assert.deepEqual(distances.map(distanceKm => meteredFare({mode, distanceKm, localHour})), expected);
    }
  });
}

const { bestFare } = require('../core/tariffs');
test('BEST inclusive slabs, concession exceptions and extensions', () => {
  const expected = [
    [10,5,12,5], [15,8,20,10], [20,10,30,15], [30,15,35,15], [35,15,40,20],
    [40,20,45,20], [45,20,50,25], [50,25,55,25], [55,25,60,30], [60,30,65,30],
    [65,32.5,70,35], [70,35,75,37.5]
  ];
  expected.forEach((row, i) => {
    for (const distanceKm of [5*i+0.001,5*i+5]) {
      row.forEach((fare, j) => assert.deepEqual(bestFare({distanceKm, ac:j>=2, concession:j%2===1}), {fare, fareConfidence:'official'}));
    }
  });
  assert.equal(bestFare({distanceKm:0,outerToll:true}).fare, 12);
  assert.throws(() => bestFare({distanceKm:-1}), RangeError);
});

const {railFare, seasonFare} = require('../core/tariffs');
test('suburban ticket slabs, minimums, surcharge and pass amortization', () => {
  assert.equal(railFare({distanceKm:10}).fare,5);
  assert.equal(railFare({distanceKm:10.01}).fare,10);
  assert.equal(railFare({distanceKm:150,travelClass:'ac'}).fare,185);
  assert.equal(railFare({distanceKm:5,travelClass:'first',child:true}).fare,25);
  assert.equal(railFare({distanceKm:50,digital:true,cidcoApplicable:true,cidcoSurcharge:5}).fare,19.4);
  assert.deepEqual(seasonFare({monthlyFare:100,period:'QST',student:true}),{fare:135,perRide:0.9});
});

const {metroFare, aggregatorFare, shareAutoFare} = require('../core/tariffs');
test('metro boundaries and bidirectional Aqua fares', () => {
  [3,12,18,24,30,36,42].forEach((distanceKm,i) => {
    assert.equal(metroFare({line:'7',distanceKm}).fare, (i+1)*10);
    assert.equal(metroFare({line:'2A',distanceKm:distanceKm+.001}).fare,(i+2)*10);
  });
  assert.equal(metroFare({line:'3',from:'BKC',to:'Dadar',pwd:true,distanceKm:5}).fare,22.5);
});
test('aggregator floor and caps, shares and feeder pricing', () => {
  const q = aggregatorFare({distanceKm:2,localHour:10,surge:5,convenienceMultiplier:3});
  assert.equal(q.surgeModel.fare,98.55);
  assert.equal(q.convenienceModel.fare,68.98);
  assert.ok(q.surgeModel.driverAmount >= q.surgeModel.fare * .8);
  assert.ok(q.convenienceModel.driverAmount >= q.convenienceModel.fare * .95);
  assert.equal(q.meteredTaxiCheaper,true);
  assert.equal(shareAutoFare({distanceKm:3,corridorActive:true,autoAllowed:true}),24);
  assert.equal(shareAutoFare({distanceKm:3,corridorActive:false,autoAllowed:true}),null);
});

test('operator-specific bus confidence and BEST pass products', () => {
  const {busFare} = require('../core/tariffs');
  assert.deepEqual(busFare({operator:'TMT',distanceKm:6}),{fare:15,fareConfidence:'estimated'});
  assert.equal(busFare({operator:'BEST',pass:'student60'}).fare,200);
});

test('fractional-paise lower surge bound and journeys beyond published rail table',()=>{
  assert.ok(aggregatorFare({distanceKm:1,localHour:9,surge:0}).surgeModel.fare>=.75*65.7);
  assert.equal(railFare({distanceKm:151}).fareConfidence,'estimated');
});
