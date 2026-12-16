/* Shared data and the CO2 model. Used by the map, the game and the data scripts.
   CO2 figures use the UK government's 2026 conversion factors where they exist, and a
   conservative "at least" estimate where they do not (private jets). Factors checked against the
   government's 2026 flat file (version 1.2) on 15 December 2026. Airliner and freighter fuel burns
   below are unsourced estimates and are not shown anywhere on the site. */
(function (root) {
  // kg of CO2 per kg of jet fuel burned (ICAO uses 3.16)
  const CO2_PER_KG_FUEL = 3.16;
  // Density of jet fuel (kerosene, Jet A-1) in kg per litre: about 0.8 (range roughly 0.775 to 0.84)
  const FUEL_KG_PER_LITRE = 0.8;
  const litresPerKm = code => typeByCode[code].burn / FUEL_KG_PER_LITRE;

  // Share of seats filled, worldwide, full year 2025 (IATA)
  const AIRLINE_LOAD_FACTOR = 0.836;
  // Share of a freighter's maximum payload typically carried: an assumption, stated as one on the site.
  // It affects only a cargo flight's total, not its figure per tonne
  const CARGO_LOAD_FACTOR = 0.7;

  /* Official UK government conversion factors 2026 (DESNZ, "Greenhouse gas reporting:
     conversion factors 2026"). Average passenger, including radiative forcing (the extra
     warming from contrails and other non-CO2 effects), kg CO2e per passenger-km. They already
     include an 8% uplift for indirect routes, so they are applied to the great-circle distance.
     Short-haul and long-haul are split at 3,700 km. */
  const GOV = {
    pax:   { domestic: 0.22928, short: 0.12786, long: 0.15282, intl: 0.14253 },
    // Air freight, kg CO2e per tonne-km, with radiative forcing
    cargo: { domestic: 4.60397, short: 1.27835, long: 0.89939, intl: 0.89939 },
    // Average container ship, kg CO2e per tonne-km
    sea: 0.01612,
    // How much counting contrails and other non-CO2 warming raises a flight's figure (with RF / without)
    rf: 1.69,
    // Average car, fuel unknown, kg CO2e per km
    car: 0.16591,
    rail: 0.03092
  };
  function haul(a, b, km) {
    const ukA = a.country === 'United Kingdom', ukB = b.country === 'United Kingdom';
    if (ukA && ukB) return 'domestic';
    if (!ukA && !ukB) return 'intl';
    return km < 3700 ? 'short' : 'long';
  }
  const HAUL_NAME = { domestic: 'UK domestic', short: 'short-haul to or from the UK', long: 'long-haul to or from the UK', intl: 'international, not touching the UK' };

  // cat: airline | cargo | private
  // burn: cruise fuel burn in kg per km (PLACEHOLDER estimates)
  // lto: fuel for landing and take-off cycle in kg (PLACEHOLDER)
  // seats: typical seats; pax: typical passengers on board (private jets)
  // payload: max payload in tonnes (freighters); kmh: cruise speed
  const TYPES = [
    { code: 'AT76', name: 'ATR 72-600', cat: 'airline', burn: 1.4, lto: 250, seats: 70, kmh: 510 },
    { code: 'E190', name: 'Embraer 190', cat: 'airline', burn: 2.3, lto: 500, seats: 100, kmh: 820 },
    { code: 'A20N', name: 'Airbus A320neo', cat: 'airline', burn: 2.6, lto: 600, seats: 180, kmh: 830 },
    { code: 'B738', name: 'Boeing 737-800', cat: 'airline', burn: 3.1, lto: 700, seats: 189, kmh: 830 },
    { code: 'A21N', name: 'Airbus A321neo', cat: 'airline', burn: 3.0, lto: 700, seats: 220, kmh: 830 },
    { code: 'B789', name: 'Boeing 787-9', cat: 'airline', burn: 5.6, lto: 1400, seats: 290, kmh: 900 },
    { code: 'A359', name: 'Airbus A350-900', cat: 'airline', burn: 5.8, lto: 1450, seats: 315, kmh: 905 },
    { code: 'B77W', name: 'Boeing 777-300ER', cat: 'airline', burn: 7.6, lto: 2000, seats: 396, kmh: 905 },
    { code: 'A388', name: 'Airbus A380', cat: 'airline', burn: 12.0, lto: 3000, seats: 555, kmh: 900 },
    { code: 'B763F', name: 'Boeing 767-300F', cat: 'cargo', burn: 5.2, lto: 1300, payload: 52, kmh: 850 },
    { code: 'B77L', name: 'Boeing 777F', cat: 'cargo', burn: 7.8, lto: 2000, payload: 102, kmh: 900 },
    { code: 'B744F', name: 'Boeing 747-400F', cat: 'cargo', burn: 11.0, lto: 2800, payload: 113, kmh: 910 },
    // Private jets: no government factor exists, so these are deliberately low ("at least") figures.
    // gph = average US gallons per hour from Conklin & de Decker (via privatejetcardcomparisons.com
    // and flycraft.com), which already includes start, taxi and take-off fuel, so lto is 0.
    // Converted at the aircraft's fastest cruise speed (fewer hours per km) and 3.04 kg per gallon.
    // seats = maximum passenger seats (per-passenger figures use PRIVATE_JET_PAX, below).
    { code: 'PC12', name: 'Pilatus PC-12', cat: 'private', gph: 69, cruiseKmh: 537, lto: 0, seats: 9, kmh: 500 },
    { code: 'C56X', name: 'Cessna Citation XLS', cat: 'private', gph: 198, cruiseKmh: 817, lto: 0, seats: 12, kmh: 790 },
    { code: 'GLF6', name: 'Gulfstream G650', cat: 'private', gph: 498, cruiseKmh: 956, lto: 0, seats: 18, kmh: 900 },
    { code: 'GL7T', name: 'Bombardier Global 7500', cat: 'private', gph: 528, cruiseKmh: 956, lto: 0, seats: 19, kmh: 900 }
  ];

  const COUNTRY = {"LHR": "United Kingdom", "LGW": "United Kingdom", "LTN": "United Kingdom", "FAB": "United Kingdom", "EDI": "United Kingdom", "GLA": "United Kingdom", "MAN": "United Kingdom", "LPL": "United Kingdom", "DUB": "Ireland", "CDG": "France", "LBG": "France", "NCE": "France", "AMS": "Netherlands", "FRA": "Germany", "MUC": "Germany", "LEJ": "Germany", "MAD": "Spain", "BCN": "Spain", "IBZ": "Spain", "FCO": "Italy", "OLB": "Italy", "GVA": "Switzerland", "ZRH": "Switzerland", "IST": "Turkey", "DXB": "United Arab Emirates", "DOH": "Qatar", "JFK": "United States", "TEB": "United States", "BOS": "United States", "ORD": "United States", "ATL": "United States", "MIA": "United States", "LAX": "United States", "VNY": "United States", "SFO": "United States", "ASE": "United States", "MEM": "United States", "CVG": "United States", "ANC": "United States", "YYZ": "Canada", "GRU": "Brazil", "JNB": "South Africa", "NBO": "Kenya", "DEL": "India", "BOM": "India", "SIN": "Singapore", "HKG": "Hong Kong", "PEK": "China", "NRT": "Japan", "ICN": "South Korea", "SYD": "Australia", "CPT": "South Africa", "EZE": "Argentina", "SCL": "Chile", "LIM": "Peru", "BOG": "Colombia", "MEX": "Mexico", "GIG": "Brazil", "AKL": "New Zealand", "MEL": "Australia", "PER": "Australia", "BNE": "Australia", "CGK": "Indonesia", "BKK": "Thailand", "PVG": "China", "LOS": "Nigeria", "CAI": "Egypt", "ADD": "Ethiopia"};

  // [IATA, city, name, lat, lon]
  const AIRPORTS = [
    ['LHR', 'London', 'Heathrow', 51.47, -0.454], ['LGW', 'London', 'Gatwick', 51.148, -0.19],
    ['LTN', 'London', 'Luton', 51.875, -0.368], ['FAB', 'Farnborough', 'Farnborough', 51.276, -0.776],
    ['EDI', 'Edinburgh', 'Edinburgh', 55.95, -3.372], ['GLA', 'Glasgow', 'Glasgow', 55.872, -4.433],
    ['MAN', 'Manchester', 'Manchester', 53.354, -2.275], ['LPL', 'Liverpool', 'John Lennon', 53.334, -2.85],
    ['DUB', 'Dublin', 'Dublin', 53.421, -6.27], ['CDG', 'Paris', 'Charles de Gaulle', 49.01, 2.548],
    ['LBG', 'Paris', 'Le Bourget', 48.969, 2.441], ['AMS', 'Amsterdam', 'Schiphol', 52.31, 4.768],
    ['FRA', 'Frankfurt', 'Frankfurt', 50.033, 8.57], ['MUC', 'Munich', 'Munich', 48.354, 11.786],
    ['LEJ', 'Leipzig', 'Leipzig/Halle', 51.432, 12.241], ['MAD', 'Madrid', 'Barajas', 40.472, -3.561],
    ['BCN', 'Barcelona', 'El Prat', 41.297, 2.078], ['IBZ', 'Ibiza', 'Ibiza', 38.873, 1.373],
    ['FCO', 'Rome', 'Fiumicino', 41.8, 12.25], ['OLB', 'Olbia', 'Costa Smeralda', 40.899, 9.518],
    ['NCE', 'Nice', "Côte d'Azur", 43.658, 7.216], ['GVA', 'Geneva', 'Geneva', 46.238, 6.109],
    ['ZRH', 'Zurich', 'Zurich', 47.458, 8.548], ['IST', 'Istanbul', 'Istanbul', 41.275, 28.752],
    ['DXB', 'Dubai', 'Dubai', 25.253, 55.364], ['DOH', 'Doha', 'Hamad', 25.273, 51.608],
    ['JFK', 'New York', 'JFK', 40.641, -73.778], ['TEB', 'New York', 'Teterboro', 40.85, -74.06],
    ['BOS', 'Boston', 'Logan', 42.365, -71.009], ['ORD', 'Chicago', "O'Hare", 41.974, -87.907],
    ['ATL', 'Atlanta', 'Hartsfield-Jackson', 33.64, -84.428], ['MIA', 'Miami', 'Miami', 25.795, -80.287],
    ['LAX', 'Los Angeles', 'LAX', 33.942, -118.408], ['VNY', 'Los Angeles', 'Van Nuys', 34.21, -118.49],
    ['SFO', 'San Francisco', 'SFO', 37.619, -122.375], ['ASE', 'Aspen', 'Aspen', 39.223, -106.869],
    ['MEM', 'Memphis', 'Memphis', 35.042, -89.977], ['CVG', 'Cincinnati', 'Cincinnati', 39.049, -84.662],
    ['ANC', 'Anchorage', 'Anchorage', 61.174, -149.996], ['YYZ', 'Toronto', 'Pearson', 43.678, -79.625],
    ['GRU', 'São Paulo', 'Guarulhos', -23.435, -46.473], ['JNB', 'Johannesburg', 'O. R. Tambo', -26.139, 28.246],
    ['NBO', 'Nairobi', 'Jomo Kenyatta', -1.319, 36.928], ['DEL', 'Delhi', 'Indira Gandhi', 28.556, 77.1],
    ['BOM', 'Mumbai', 'Chhatrapati Shivaji', 19.09, 72.868], ['SIN', 'Singapore', 'Changi', 1.364, 103.991],
    ['HKG', 'Hong Kong', 'Hong Kong', 22.308, 113.918], ['PEK', 'Beijing', 'Capital', 40.08, 116.584],
    ['NRT', 'Tokyo', 'Narita', 35.772, 140.393], ['ICN', 'Seoul', 'Incheon', 37.46, 126.44],
    ['SYD', 'Sydney', 'Kingsford Smith', -33.94, 151.175],
    ["CPT", "Cape Town", "Cape Town", -33.965, 18.602],
    ["EZE", "Buenos Aires", "Ezeiza", -34.822, -58.536],
    ["SCL", "Santiago", "Arturo Merino Ben\u00edtez", -33.393, -70.786],
    ["LIM", "Lima", "Jorge Ch\u00e1vez", -12.022, -77.114],
    ["BOG", "Bogot\u00e1", "El Dorado", 4.702, -74.147],
    ["MEX", "Mexico City", "Benito Ju\u00e1rez", 19.436, -99.072],
    ["GIG", "Rio de Janeiro", "Gale\u00e3o", -22.81, -43.25],
    ["AKL", "Auckland", "Auckland", -37.008, 174.792],
    ["MEL", "Melbourne", "Tullamarine", -37.669, 144.841],
    ["PER", "Perth", "Perth", -31.94, 115.967],
    ["BNE", "Brisbane", "Brisbane", -27.384, 153.117],
    ["CGK", "Jakarta", "Soekarno-Hatta", -6.126, 106.656],
    ["BKK", "Bangkok", "Suvarnabhumi", 13.69, 100.75],
    ["PVG", "Shanghai", "Pudong", 31.143, 121.805],
    ["LOS", "Lagos", "Murtala Muhammed", 6.577, 3.321],
    ["CAI", "Cairo", "Cairo", 30.122, 31.406],
    ["ADD", "Addis Ababa", "Bole", 8.978, 38.799]
  ].map(([iata, city, name, lat, lon]) => ({ iata, city, name, lat, lon, country: COUNTRY[iata] })); // country is replaced below

  /* Every other airport comes from OurAirports (data/airports.js, built by
     scripts/build_airports.py): all airports with an IATA code, plus large and medium airports
     without one. The hand-written list above keeps its tidier city and airport names. */
  const DATA = (typeof module !== 'undefined') ? require('../data/airports.js') : root.AIRPORT_DATA;
  const byData = new Map(DATA.airports.map(r => [r[0], r]));
  const flagOf = iso => [...iso].map(ch => String.fromCodePoint(0x1F1E6 + ch.charCodeAt(0) - 65)).join('');
  for (const a of AIRPORTS) {
    const r = byData.get(a.iata);
    if (r) { a.iso = r[5]; a.region = r[6]; a.rank = r[7]; a.routes = r[8]; }
  }
  const curated = new Set(AIRPORTS.map(a => a.iata));
  for (const [iata, city, name, lat, lon, iso, region, rank, routes] of DATA.airports) {
    if (!curated.has(iata)) AIRPORTS.push({ iata, city, name, lat, lon, iso, region, rank, routes });
  }
  // Extra search words for some countries (abbreviations and common names)
  const COUNTRY_ALIASES = {
    'United Kingdom': 'uk gb great britain britain', 'United States': 'us usa america',
    'United Arab Emirates': 'uae emirates', 'South Korea': 'korea', 'Netherlands': 'holland',
    'Hong Kong': 'china', 'Czech Republic': 'czechia', 'Turkey': 'turkiye', 'Macau': 'china'
  };
  for (const a of AIRPORTS) {
    a.country = DATA.countries[a.iso] || a.country || '';
    a.flag = a.iso ? flagOf(a.iso) : '';
    // Label: city, then the airport name only if it adds something
    const n = a.name, c = a.city;
    a.label = (n === c || !n ? c : n.startsWith(c) || n.includes(c) ? n : `${c}, ${n}`) + ` (${a.iata})`;
    a.search = [a.iata, c, n, a.country, COUNTRY_ALIASES[a.country] || '', DATA.regions[a.region] || ''].join(' ');
    a.rank = a.rank ?? 3;
    a.routes = a.routes ?? 0;
  }

  // Average passengers on a private flight that carries anyone: 4.7 (Transport & Environment,
  // 2021, from industry data). 41% of private flights fly empty; leaving those out keeps
  // the per-passenger figure on the low side.
  const PRIVATE_JET_PAX = 4.7;
  const KG_PER_US_GALLON = 3.04;   // Jet A at about 6.7 lb per US gallon
  TYPES.forEach(t => { if (t.gph) t.burn = t.gph * KG_PER_US_GALLON / t.cruiseKmh; });
  const typeByCode = Object.fromEntries(TYPES.map(t => [t.code, t]));

  /* Live aircraft are drawn and grouped as the nearest of the types above, but their totals use
     their own size, by ICAO type code (the "icao" field in flights.json):
     SEATS: typical seats (manufacturers' standard layouts; airlines vary). Only a flight's total
       depends on it, not the figure per passenger.
     PAYLOAD: a freighter's maximum payload in tonnes. Likewise only the total.
     JETS: business jets' average US gallons per hour (Conklin & de Decker, via
       privatejetcardcomparisons.com) and fastest cruise speed in km/h, which gives the lowest fuel
       per km. Where a code covers several models the thriftiest is used, and a jet that source
       doesn't list gets a thriftier comparable one's figure, so "at least" holds. */
  const SEATS = { AT45: 48, AT46: 48, AT72: 70, AT75: 70, DH8B: 37, DH8C: 50, DH8D: 78, SF34: 34, JS41: 29, D328: 32, F50: 50,
    E135: 37, E145: 50, E170: 76, E175: 76, E75L: 76, E75S: 76, E195: 118, E290: 106, E295: 136, CRJ2: 50, CRJ7: 70, CRJ9: 76, CRJX: 100,
    BCS1: 110, BCS3: 140, F70: 80, F100: 100, RJ85: 95, RJ1H: 100, SU95: 98, A318: 107, A319: 134, A19N: 140, A320: 165,
    B733: 130, B734: 150, B736: 110, B737: 135, B738: 175, B739: 180, B37M: 150, B38M: 178, B39M: 193, B3XM: 204, B752: 195, B753: 230,
    MD82: 150, MD83: 150, MD88: 150, MD90: 155, B712: 115, C919: 160, A321: 200,
    B788: 245, B78X: 330, A332: 250, A333: 295, A338: 257, A339: 287, B762: 200, B763: 225, B764: 240, A306: 266, A310: 220, IL96: 260,
    A35K: 360, A342: 260, A343: 290, A345: 300, A346: 340, B772: 330, B773: 390, B77L: 310, B778: 390, B779: 420, B744: 400, B748: 410, B74S: 276 };
  const PAYLOAD = { AT45: 5, AT46: 5, AT72: 8.5, AT75: 8.5, AT76: 8.5, B733: 16, B734: 18, B737: 18, B738: 23, B752: 33, B753: 33, A320: 21, A321: 27,
    B762: 42, B763: 52, A306: 48, A310: 39, A332: 65, A333: 61, MD11: 90, B77L: 102, B77W: 100, B744: 113, B748: 134 };
  const JETS = { SF50: [81, 576], C510: [90, 630], E50P: [113, 750], HDJT: [118, 782], C525: [134, 720], C25M: [134, 748], PRM1: [134, 835], C25A: [141, 774],
    C25B: [148, 770], BE40: [151, 870], C501: [160, 662], C550: [170, 746], E55P: [183, 859], PC24: [191, 815], LJ40: [198, 860], LJ70: [198, 860],
    C650: [198, 874], LJ75: [199, 860], C560: [205, 795], LJ45: [205, 860], C25C: [209, 835], LJ60: [219, 863], ASTR: [228, 880], G150: [228, 880],
    LJ35: [229, 860], E545: [248, 863], E550: [256, 863], G200: [278, 900], C680: [281, 848], F2TH: [284, 893], G280: [286, 900], H25B: [291, 863], H25C: [291, 863],
    CL30: [295, 870], CL35: [297, 870], C68A: [315, 826], C700: [316, 895], CL60: [329, 882], F900: [335, 893], FA8X: [335, 953], FA6X: [335, 956],
    E35L: [380, 850], FA7X: [385, 953], C750: [386, 978], GLF5: [438, 941], GA5C: [455, 956], GA6C: [455, 956], GL5T: [472, 950], GA7C: [498, 982], GA8C: [498, 982],
    GLEX: [512, 950], GLF4: [517, 935] };
  // The aircraft whose size is used for a flight: its own where known, or the type it is drawn as
  function specOf(typeCode, icao) {
    const t = typeByCode[typeCode];
    if (t.cat === 'airline' && SEATS[icao]) return { ...t, seats: SEATS[icao] };
    if (t.cat === 'cargo' && PAYLOAD[icao]) return { ...t, payload: PAYLOAD[icao] };
    if (t.cat === 'private' && JETS[icao]) { const [gph, v] = JETS[icao]; return { ...t, gph, cruiseKmh: v, burn: gph * KG_PER_US_GALLON / v }; }
    return t;
  }

  // Size classes used by the game, smallest first. Grouped by how big the aircraft is,
  // not by who flies it, so a cargo 747 and an A380 are both "Huge".
  const SIZES = [
    { id: 'small',  name: 'Small',      desc: 'light jets and turboprops', codes: ['PC12', 'C56X'] },
    { id: 'medium', name: 'Medium',     desc: 'large business jets and regional airliners', codes: ['GLF6', 'GL7T', 'AT76', 'E190'] },
    { id: 'large',  name: 'Large',      desc: 'single-aisle airliners', codes: ['A20N', 'B738', 'A21N'] },
    { id: 'xl',     name: 'Very large', desc: 'twin-engine wide-bodies', codes: ['B789', 'A359', 'B763F', 'B77W', 'B77L'] },
    { id: 'huge',   name: 'Huge',       desc: 'four-engine jumbos', codes: ['A388', 'B744F'] }
  ];
  SIZES.forEach((z, i) => { z.rank = i; z.codes.forEach(c => { typeByCode[c].size = z.id; }); });
  const sizeById = Object.fromEntries(SIZES.map(z => [z.id, z]));
  const LITRES_PER_MILE = code => litresPerKm(code) * 1.609344;
  const airportByCode = Object.fromEntries(AIRPORTS.map(a => [a.iata, a]));

  // Great-circle distance in km (haversine, mean Earth radius 6371 km)
  function distanceKm(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Initial bearing from a to b in degrees (0 = north)
  // Plain map direction (rhumb line): the constant compass heading you would follow on a
  // flat map, east-west distance taken the short way round. New York to Nice is east, not
  // the north-east start of the shortest (great-circle) route.
  function mapBearing(a, b) {
    const r = Math.PI / 180;
    let dLon = (b.lon - a.lon) * r;
    if (dLon > Math.PI) dLon -= 2 * Math.PI; else if (dLon < -Math.PI) dLon += 2 * Math.PI;
    const dPsi = Math.log(Math.tan(Math.PI / 4 + b.lat * r / 2) / Math.tan(Math.PI / 4 + a.lat * r / 2));
    return (Math.atan2(dLon, dPsi) / r + 360) % 360;
  }
  function bearing(a, b) {
    const rad = Math.PI / 180;
    const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
    const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
      Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
    return (Math.atan2(y, x) / rad + 360) % 360;
  }

  // CO2 for one journey. Returns tonnes in total and per person (or per tonne of cargo).
  /* CO2e for one journey, in tonnes.
     Airliners: government factor per passenger-km x distance gives the per-passenger figure;
       the flight total multiplies by the passengers on board (seats x load factor).
     Cargo: government factor per tonne-km x distance per tonne; total uses payload x load factor.
     Private jets: no government factor, so a conservative estimate, flagged atLeast:
       CO2 from fuel only (no non-CO2 warming, no fuel production), 4.7 passengers, empty legs ignored. */
  /* CO2 per hour of flying, for live aircraft whose route is not published (most private jets).
     Same sources as journeyCO2: airliners and cargo use the government's international factors (no
     UK link known) at the aircraft's speed over the ground; private jets use their average fuel
     burn per hour, with no contrail warming, shared between 4.7 passengers ("at least"). */
  function hourlyCO2(typeCode, kmh, icao) {
    const t = specOf(typeCode, icao);
    let share, total, unit = 'passenger', atLeast = false, basis;
    if (t.cat === 'airline') {
      share = GOV.pax.intl * kmh / 1000; total = share * t.seats * AIRLINE_LOAD_FACTOR;
      basis = `Route not known, so per hour: UK government factor for international flights, ${GOV.pax.intl} kg of CO₂ per passenger-km, at its current speed`;
    } else if (t.cat === 'cargo') {
      share = GOV.cargo.intl * kmh / 1000; total = share * t.payload * CARGO_LOAD_FACTOR; unit = 'tonne of cargo';
      basis = `Route not known, so per hour: UK government air freight factor, ${GOV.cargo.intl} kg of CO₂ per tonne-km, at its current speed`;
    } else {
      // The source gives fuel per hour, so it is used as it is, whatever the speed: a jet flying slowly
      // (climbing, descending) covers less ground but does not burn proportionally less
      total = t.gph * KG_PER_US_GALLON * CO2_PER_KG_FUEL / 1000; share = total / Math.min(PRIVATE_JET_PAX, t.seats); atLeast = true;
      basis = `Private jets rarely publish their route, so this is per hour of flying. Conservative estimate: CO₂ from fuel only, with no contrail warming (${t.gph} US gallons per hour), shared between ${PRIVATE_JET_PAX} passengers`;
    }
    return { total, share, unit, atLeast, basis, perHour: true };
  }
  function journeyCO2(typeCode, km, a, b, icao) {
    const t = specOf(typeCode, icao), h = haul(a, b, km);
    let share, total, unit = 'passenger', atLeast = false, basis;
    if (t.cat === 'airline') {
      const f = GOV.pax[h];
      share = f * km / 1000;
      total = share * t.seats * AIRLINE_LOAD_FACTOR;
      basis = `UK government factor for ${HAUL_NAME[h]} flights: ${f} kg of CO₂ per passenger-km, counting the extra warming from contrails as CO₂`;
    } else if (t.cat === 'cargo') {
      const f = GOV.cargo[h];
      share = f * km / 1000; unit = 'tonne of cargo';
      total = share * t.payload * CARGO_LOAD_FACTOR;
      basis = `UK government air freight factor (${HAUL_NAME[h]}): ${f} kg of CO₂ per tonne-km, counting the extra warming from contrails as CO₂`;
    } else {
      total = (t.lto + t.burn * km) * CO2_PER_KG_FUEL / 1000;
      share = total / Math.min(PRIVATE_JET_PAX, t.seats);
      atLeast = true;
      basis = `No government figure for private jets. Conservative estimate: CO₂ from fuel only, with no contrail warming (${t.gph} US gallons per hour at top cruise speed), shared between ${PRIVATE_JET_PAX} passengers, the average on private flights that carry anyone; 41% fly empty, which is not counted`;
    }
    return { total, share, unit, atLeast, basis, haul: h };
  }

  /* Cruise ships. No live ship data yet, so these are conservative "at least" estimates from
     published, verified EU emissions data (EU MRV): 317 g of CO2 per passenger per nautical mile,
     the 2023 figure for Anthem of the Seas, a large modern ship burning heavy fuel oil (reported
     by the ICCT). It is applied to every ship with every berth full. That is on the low side:
     Norwegian Epic (4,100 passengers) emits about 2 tonnes per nautical mile, or 490 g each, and
     Disney Dream (2,500) nearly 1.5 tonnes, or 590 g each (Which?, from 2023 MRV data). CO2 only: unlike the flight
     figures, no extra warming is added. */
  const CRUISE_G_PER_PAX_NM = 317;
  const CRUISE_SIZES = [
    { id: 'small', name: 'Small', desc: 'expedition and boutique ships, under 1,000 passengers', berths: 500 },
    { id: 'medium', name: 'Medium', desc: '1,000 to 2,500 passengers', berths: 1800 },
    { id: 'large', name: 'Large', desc: '2,500 to 3,500 passengers', berths: 3000 },
    { id: 'xl', name: 'Very large', desc: '3,500 to 5,000 passengers', berths: 4300 },
    { id: 'huge', name: 'Huge', desc: 'over 5,000 passengers, the biggest ships afloat', berths: 6000 }
  ];
  CRUISE_SIZES.forEach((z, i) => { z.rank = i; });
  const cruiseSizeById = Object.fromEntries(CRUISE_SIZES.map(z => [z.id, z]));
  // A real ship with a known passenger capacity, at the same per-passenger rate (all berths full)
  function cruiseCO2ForPax(pax, km) {
    const nm = km / 1.852, share = CRUISE_G_PER_PAX_NM * nm / 1e6;
    return { total: share * pax, share, atLeast: true,
      basis: `Estimated from verified EU emissions data: at least ${CRUISE_G_PER_PAX_NM} g of CO₂ per passenger per nautical mile (the figure for Anthem of the Seas, a large modern ship), with all ${pax.toLocaleString('en-GB')} passengers on board` };
  }
  function cruiseCO2(sizeId, km) {
    const z = cruiseSizeById[sizeId], nm = km / 1.852;
    const share = CRUISE_G_PER_PAX_NM * nm / 1e6;             // tonnes per passenger
    const total = share * z.berths;
    return { total, share, unit: 'passenger', atLeast: true,
      basis: `No live ship data, so a conservative estimate from verified EU emissions data: at least ${CRUISE_G_PER_PAX_NM} g of CO₂ per passenger per nautical mile (the figure for Anthem of the Seas, a large modern ship) with every one of about ${z.berths.toLocaleString('en-GB')} berths full` };
  }

  /* Trains (the game's train round). The UK government's rail factor (GOV.rail) is an average per
     passenger-km, so a train's total is its seats, times the share typically filled, times the
     distance. Rail routes run a fifth further than the straight line, as in the journey planner. */
  const RAIL_DETOUR = 1.2;
  const RAIL_LOAD_FACTOR = 0.6;   // share of seats filled: an assumption, stated on the site
  // Train sizes, smallest first, by the kind of train: the seats are typical for that kind
  const TRAIN_SIZES = [
    { id: 'small', name: 'Light', desc: 'a tram or a single-car railcar', seats: 90 },
    { id: 'medium', name: 'Regional', desc: 'two or three coaches', seats: 260 },
    { id: 'large', name: 'Intercity', desc: 'five or six coaches', seats: 480 },
    { id: 'xl', name: 'Long distance', desc: 'nine to twelve coaches', seats: 800 },
    { id: 'huge', name: 'High speed', desc: 'a sixteen-car high-speed train', seats: 1300 }
  ];
  TRAIN_SIZES.forEach((z, i) => { z.rank = i; });
  const trainSizeById = Object.fromEntries(TRAIN_SIZES.map(z => [z.id, z]));
  function trainCO2(sizeId, km) {
    const z = trainSizeById[sizeId], share = GOV.rail * km / 1000;   // tonnes per passenger
    const total = share * z.seats * RAIL_LOAD_FACTOR;
    return { total, share, unit: 'passenger', atLeast: false,
      basis: `UK government rail factor, ${GOV.rail} kg of CO₂ per passenger-km, for ${km.toFixed(0)} km by rail; a ${z.name.toLowerCase()} train with ${z.seats} seats, ${Math.round(RAIL_LOAD_FACTOR * 100)}% of them filled (an assumption)` };
  }

  // Cruise ports, from data/cruises.js, shaped like airports so the map and game can use them
  const CDATA = (typeof module !== 'undefined') ? require('../data/cruises.js') : root.CRUISE_DATA;
  const PORTS = (CDATA ? CDATA.ports : []).map(p => {
    const country = DATA.countries[p.iso] || p.iso;
    return { iata: p.id, city: p.city, name: '', lat: p.at[1], lon: p.at[0], iso: p.iso, country, flag: flagOf(p.iso),
      label: p.city, port: true, search: [p.id, p.city, country, COUNTRY_ALIASES[country] || '', 'port'].join(' ') };
  });
  // Every port that can be guessed in the cruise game: the ports above, plus about 335 more real
  // cruise ports (data/extra_ports.js). Answers always come from the ports above, which have routes.
  const EXTRA = (typeof module !== 'undefined') ? (() => { try { return require('../data/extra_ports.js'); } catch { return []; } })() : (root.EXTRA_PORTS || []);
  const GUESS_PORTS = PORTS.concat(EXTRA.map(p => {
    const country = DATA.countries[p.iso] || p.iso;
    return { iata: p.id, city: p.city, name: '', lat: p.at[1], lon: p.at[0], iso: p.iso, country, flag: flagOf(p.iso),
      label: p.city, port: true, search: [p.id, p.city, country, COUNTRY_ALIASES[country] || '', 'port'].join(' ') };
  }));
  const portById = Object.fromEntries(GUESS_PORTS.map(p => [p.iata, p]));
  const seaRoute = (from, to) => {
    if (!CDATA) return null;
    const r = CDATA.routes[`${from}-${to}`] || CDATA.routes[`${to}-${from}`];
    if (!r) return null;
    return CDATA.routes[`${from}-${to}`] ? r : { km: r.km, line: [...r.line].reverse() };
  };

  const MODEL = { CO2_PER_KG_FUEL, FUEL_KG_PER_LITRE, litresPerKm, AIRLINE_LOAD_FACTOR, CARGO_LOAD_FACTOR,
    GOV, haul, hourlyCO2, RAIL_DETOUR, RAIL_LOAD_FACTOR, TRAIN_SIZES, trainSizeById, trainCO2, PRIVATE_JET_PAX, CRUISE_G_PER_PAX_NM, CRUISE_SIZES, cruiseSizeById, cruiseCO2, cruiseCO2ForPax, PORTS, GUESS_PORTS, portById, seaRoute, CRUISE_DATA: CDATA, TYPES, SIZES, sizeById, SEATS, PAYLOAD, JETS, specOf, LITRES_PER_MILE, AIRPORTS, typeByCode, airportByCode, distanceKm, bearing, mapBearing, journeyCO2 };
  if (typeof module !== 'undefined') module.exports = MODEL; else root.MODEL = MODEL;
})(this);
