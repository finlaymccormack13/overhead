// Generates SAMPLE data for the prototype: data/flights.json and data/puzzles.json.
// The real site will replace flights.json with fetch_flights.py output on a schedule.
// Run: node scripts/make_sample_data.js
const fs = require('fs');
const path = require('path');
const M = require('../site/js/model.js');

let seed = 20261214;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = a => a[Math.floor(rnd() * a.length)];

const SHORT = ['LHR', 'LGW', 'EDI', 'GLA', 'MAN', 'LPL', 'DUB', 'CDG', 'AMS', 'FRA', 'MUC', 'MAD', 'BCN', 'FCO', 'ZRH', 'GVA', 'NCE', 'IST', 'IBZ'];
const LONG = ['LHR', 'CDG', 'AMS', 'FRA', 'DXB', 'DOH', 'JFK', 'BOS', 'ORD', 'ATL', 'MIA', 'LAX', 'SFO', 'YYZ', 'GRU', 'JNB', 'NBO', 'DEL', 'BOM', 'SIN', 'HKG', 'PEK', 'NRT', 'ICN', 'SYD', 'MAN', 'EDI', 'EZE', 'SCL', 'BOG', 'MEX', 'AKL', 'MEL', 'PER', 'CPT', 'ADD', 'CAI', 'BKK', 'CGK', 'PVG', 'LOS', 'IST'];
// Regional networks so every inhabited continent has traffic
const ASIA = ['SIN', 'HKG', 'PEK', 'PVG', 'NRT', 'ICN', 'BKK', 'CGK', 'DEL', 'BOM', 'DXB', 'DOH'];
const OCEANIA = ['SYD', 'MEL', 'BNE', 'PER', 'AKL'];
const SOUTH_AMERICA = ['GRU', 'GIG', 'EZE', 'SCL', 'LIM', 'BOG', 'MEX'];
const AFRICA = ['JNB', 'CPT', 'NBO', 'ADD', 'LOS', 'CAI'];
const US = ['JFK', 'BOS', 'ORD', 'ATL', 'MIA', 'LAX', 'SFO', 'YYZ', 'MEM', 'CVG'];
const CARGO = ['LEJ', 'CVG', 'MEM', 'ANC', 'HKG', 'PEK', 'FRA', 'DXB', 'ICN', 'JFK', 'LHR', 'EDI'];
const PRIVATE = ['LTN', 'FAB', 'LBG', 'TEB', 'VNY', 'GVA', 'NCE', 'OLB', 'IBZ', 'ASE', 'ZRH', 'DXB', 'EDI', 'MIA', 'MEX', 'SYD', 'JNB'];

function route(pool, minKm, maxKm) {
  for (;;) {
    const a = M.airportByCode[pick(pool)], b = M.airportByCode[pick(pool)];
    if (a === b) continue;
    const d = M.distanceKm(a, b);
    if (d >= minKm && d <= maxKm) return [a, b, d];
  }
}

function typeFor(cat, d) {
  if (cat === 'airline') {
    if (d < 600) return pick(['AT76', 'E190', 'A20N']);
    if (d < 4000) return pick(['E190', 'A20N', 'B738', 'A21N', 'A20N', 'B738']);
    return pick(['B789', 'A359', 'B77W', 'B789', 'A388']);
  }
  if (cat === 'cargo') return d < 4000 ? 'B763F' : pick(['B77L', 'B744F', 'B77L']);
  if (d < 800) return pick(['PC12', 'C56X']);
  if (d < 2500) return pick(['C56X', 'GLF6']);
  return pick(['GLF6', 'GL7T']);
}

const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const reg = () => 'G-' + Array.from({ length: 4 }, () => pick(letters.split(''))).join('');

const flights = [];
const add = (cat, pool, min, max, n) => {
  for (let i = 0; i < n; i++) {
    const [a, b, d] = route(pool, min, max);
    const type = typeFor(cat, d);
    flights.push({
      id: flights.length + 1,
      callsign: cat === 'private' ? reg() : (cat === 'cargo' ? 'CGO' : 'SMP') + (100 + Math.floor(rnd() * 900)),
      cat, type, from: a.iata, to: b.iata,
      progress: +rnd().toFixed(3)
    });
  }
};
add('airline', SHORT, 250, 3500, 120);
add('airline', LONG, 3500, 16000, 55);
add('airline', US, 300, 4500, 25);
add('airline', ASIA, 300, 6000, 55);
add('airline', OCEANIA, 300, 4500, 18);
add('airline', SOUTH_AMERICA, 300, 7500, 22);
add('airline', AFRICA, 300, 6000, 14);
add('cargo', CARGO, 600, 14000, 35);
add('private', PRIVATE, 150, 12000, 45);

const out = path.join(__dirname, '..', 'site', 'data');
fs.writeFileSync(path.join(out, 'flights.json'), JSON.stringify({
  sample: true,
  generated: '2026-12-14T13:50:00Z',
  note: 'Made-up sample flights for the prototype. Replace with fetch_flights.py output.',
  flights
}));

// Hand-picked daily puzzles: each one teaches something about who emits what.
const puzzles = [
  { from: 'LTN', to: 'NCE', type: 'GLF6', lesson: 'A private jet to the Riviera emits more per person than most people do from a year of driving.' },
  { from: 'EDI', to: 'LHR', type: 'A20N', lesson: 'A short domestic hop. The train covers the same trip, usually city centre to city centre.' },
  { from: 'LHR', to: 'JFK', type: 'B77W', lesson: 'One transatlantic return is a big share of a typical person\'s yearly footprint.' },
  { from: 'FAB', to: 'GVA', type: 'C56X', lesson: 'Small jet, few passengers: the per-person figure is what stands out.' },
  { from: 'LEJ', to: 'JFK', type: 'B77L', lesson: 'Express air freight: next-day delivery has a large carbon cost per tonne.' },
  { from: 'MAN', to: 'DXB', type: 'A388', lesson: 'The biggest airliner burns the most fuel, but full seats spread it thinly.' },
  { from: 'LBG', to: 'OLB', type: 'GLF6', lesson: 'Summer weekend jets to Sardinia make up a seasonal spike in private flying.' },
  { from: 'GLA', to: 'LGW', type: 'B738', lesson: 'Domestic flights in Britain are short enough that rail is a real alternative.' },
  { from: 'TEB', to: 'ASE', type: 'GL7T', lesson: 'A ski-trip private jet: thousands of km with a handful of passengers.' },
  { from: 'AMS', to: 'BCN', type: 'A21N', lesson: 'A full, modern narrow-body is one of the least carbon-intensive ways to fly.' },
  { from: 'HKG', to: 'ANC', type: 'B744F', lesson: 'Old four-engine freighters still carry much of the world\'s air cargo.' },
  { from: 'DUB', to: 'LHR', type: 'AT76', lesson: 'Turboprops burn far less fuel than jets on short routes.' }
];
fs.writeFileSync(path.join(out, 'puzzles.json'), JSON.stringify({ start: '2026-12-14', puzzles }));
console.log(flights.length, 'flights,', puzzles.length, 'puzzles');
