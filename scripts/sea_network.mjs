/* Cruise ports and a hand-made network of sea waypoints (straits, capes, channels).
   Routes between ports are the shortest path through this network, and every link is checked
   against the 1:50m coastline by scripts/build_cruises.mjs so no route crosses land.
   Coordinates are [longitude, latitude]. Port points sit just off the quay. */

export const PORTS = [
  // Northern Europe and the Atlantic islands
  { id: 'SOU', city: 'Southampton', iso: 'GB', at: [-1.33, 50.83] },
  { id: 'DVR', city: 'Dover', iso: 'GB', at: [1.36, 51.10] },
  { id: 'CPH', city: 'Copenhagen', iso: 'DK', at: [12.62, 55.70] },
  { id: 'KEL', city: 'Kiel', iso: 'DE', at: [10.20, 54.40] },
  { id: 'OSL', city: 'Oslo', iso: 'NO', at: [10.70, 59.88] },
  { id: 'BGO', city: 'Bergen', iso: 'NO', at: [5.28, 60.40] },
  { id: 'SVG', city: 'Stavanger', iso: 'NO', at: [5.70, 58.98] },
  { id: 'TLL', city: 'Tallinn', iso: 'EE', at: [24.77, 59.46] },
  { id: 'HEL', city: 'Helsinki', iso: 'FI', at: [24.96, 60.15] },
  { id: 'RKV', city: 'Reykjavík', iso: 'IS', at: [-21.95, 64.16] },
  { id: 'LIS', city: 'Lisbon', iso: 'PT', at: [-9.12, 38.70] },
  { id: 'FNC', city: 'Funchal', iso: 'PT', at: [-16.90, 32.64] },
  { id: 'TCI', city: 'Santa Cruz de Tenerife', iso: 'ES', at: [-16.23, 28.47] },
  // Mediterranean
  { id: 'MLG', city: 'Málaga', iso: 'ES', at: [-4.42, 36.70] },
  { id: 'BCN', city: 'Barcelona', iso: 'ES', at: [2.18, 41.36] },
  { id: 'PMI', city: 'Palma', iso: 'ES', at: [2.63, 39.55] },
  { id: 'MRS', city: 'Marseille', iso: 'FR', at: [5.34, 43.33] },
  { id: 'GOA', city: 'Genoa', iso: 'IT', at: [8.91, 44.40] },
  { id: 'CVV', city: 'Civitavecchia (Rome)', iso: 'IT', at: [11.77, 42.09] },
  { id: 'NAP', city: 'Naples', iso: 'IT', at: [14.27, 40.83] },
  { id: 'TRS', city: 'Trieste', iso: 'IT', at: [13.75, 45.65] },
  { id: 'DBV', city: 'Dubrovnik', iso: 'HR', at: [18.07, 42.66] },
  { id: 'MLA', city: 'Valletta', iso: 'MT', at: [14.52, 35.90] },
  { id: 'PIR', city: 'Piraeus (Athens)', iso: 'GR', at: [23.62, 37.93] },
  { id: 'JTR', city: 'Santorini', iso: 'GR', at: [25.42, 36.42] },
  { id: 'KUS', city: 'Kuşadası', iso: 'TR', at: [27.25, 37.87] },
  // Caribbean and Gulf of Mexico
  { id: 'MIA', city: 'Miami', iso: 'US', at: [-80.13, 25.76] },
  { id: 'FLL', city: 'Fort Lauderdale', iso: 'US', at: [-80.10, 26.09] },
  { id: 'PCV', city: 'Port Canaveral', iso: 'US', at: [-80.58, 28.41] },
  { id: 'GLS', city: 'Galveston', iso: 'US', at: [-94.75, 29.30] },
  { id: 'NAS', city: 'Nassau', iso: 'BS', at: [-77.35, 25.09] },
  { id: 'CZM', city: 'Cozumel', iso: 'MX', at: [-86.98, 20.50] },
  { id: 'SJU', city: 'San Juan', iso: 'PR', at: [-66.11, 18.47] },
  { id: 'STT', city: 'Charlotte Amalie', iso: 'VI', at: [-64.93, 18.32] },
  { id: 'SXM', city: 'Philipsburg', iso: 'SX', at: [-63.05, 18.01] },
  { id: 'BGI', city: 'Bridgetown', iso: 'BB', at: [-59.63, 13.10] },
  // Pacific Northwest and Alaska
  { id: 'SEA', city: 'Seattle', iso: 'US', at: [-122.36, 47.61] },
  { id: 'YVR', city: 'Vancouver', iso: 'CA', at: [-123.11, 49.30] },
  { id: 'SIT', city: 'Sitka', iso: 'US', at: [-135.36, 57.04] },
  { id: 'KTN', city: 'Ketchikan', iso: 'US', at: [-131.67, 55.34] },
  // South-east Asia
  { id: 'SIN', city: 'Singapore', iso: 'SG', at: [103.84, 1.25] },
  { id: 'PKL', city: 'Port Klang', iso: 'MY', at: [101.36, 2.99] },
  { id: 'PEN', city: 'Penang', iso: 'MY', at: [100.36, 5.42] },
  { id: 'HKT', city: 'Phuket', iso: 'TH', at: [98.40, 7.86] }
];

// Sea waypoints
export const WAYPOINTS = {
  // English Channel, Biscay, Iberia
  CHAN_E: [1.6, 50.9], CHAN_C: [-1.0, 50.45], CHAN_W: [-4.6, 49.9], USHANT: [-5.9, 48.4],
  BISCAY: [-8.0, 46.0], FINIS: [-10.2, 43.1], ROCA: [-9.9, 38.7], STVINC: [-9.4, 36.7],
  GIB_W: [-6.3, 35.95], GIB_E: [-4.8, 36.05], ALBORAN: [-2.5, 36.3],
  // Atlantic islands and Iceland
  MADEIRA_E: [-16.5, 32.5], TENERIFE_E: [-16.0, 28.6], ATL_W: [-14.0, 45.0], ICE_S: [-20.5, 62.8],
  ICE_SW: [-23.0, 63.6], FAROE_S: [-7.0, 61.2], SHETLAND: [-0.8, 59.8],
  // Western and central Mediterranean
  BALEAR_N: [2.6, 40.6], LIONS: [4.6, 42.5], LIGURIA: [8.6, 43.6], CORSICA_N: [9.6, 43.3],
  TYRRH_N: [10.6, 42.0], TYRRH_C: [12.4, 40.2], SARD_S: [9.0, 38.4], SICILY_CH: [11.8, 37.3],
  SICILY_S: [13.6, 36.6], MALTA_E: [15.0, 35.9], IONIAN: [18.0, 37.5], OTRANTO: [18.9, 40.0],
  ADRIA_S: [17.6, 42.2], ADRIA_C: [15.5, 43.4], ADRIA_N: [13.4, 44.9], NAPLES_B: [14.0, 40.4],
  // Greece and Turkey
  MATAPAN: [22.4, 35.9], KYTHIRA_E: [23.5, 36.4], SARONIC: [23.6, 37.6], AEGEAN_S: [25.0, 36.8],
  CYCLADES_E: [26.3, 37.1], SAMOS_W: [26.9, 37.65],
  // North Sea, Skagerrak, Baltic
  NSEA_S: [2.4, 52.4], NSEA_C: [4.0, 55.5], NSEA_N: [3.6, 58.5], NOR_SW: [6.5, 57.7],
  NOR_W: [4.6, 59.6], BERGEN_W: [4.7, 60.4], SKAGERRAK: [9.5, 58.0], OSLOFJ_S: [10.6, 59.0], OSLOFJ_N: [10.6, 59.6],
  SKAGEN: [10.8, 57.9], KATTEGAT: [11.4, 56.7], GREATBELT: [10.95, 55.55], FEHMARN: [11.3, 54.6],
  KIEL_B: [10.4, 54.55], BALTIC_SW: [13.0, 54.9], FALSTERBO: [12.75, 55.3], BORNHOLM: [15.2, 55.7],
  BALTIC_C: [18.5, 57.0], BALTIC_N: [21.0, 59.0], GULF_FIN: [24.3, 59.7],
  // Florida, Bahamas, Caribbean, Gulf of Mexico
  FL_E: [-79.8, 26.4], FL_CAN: [-80.2, 28.4], NWPROV: [-78.8, 25.95], NEPROV: [-77.3, 25.4],
  ABACO_E: [-76.3, 26.5], TURKS_N: [-71.5, 22.4], PR_N: [-66.4, 19.0], ANEGADA: [-64.2, 18.9],
  LEEWARD: [-61.8, 17.4], BARBADOS_N: [-59.6, 13.6], FL_STRAIT: [-81.0, 23.9], CUBA_W: [-84.6, 22.6],
  YUCATAN: [-85.8, 21.8], GULF_C: [-89.5, 25.5], GALV_OFF: [-94.6, 29.1],
  // Pacific Northwest and Alaska
  PUGET_N: [-122.6, 48.1], JDF_E: [-123.3, 48.25], HARO: [-123.25, 48.65], GEORGIA_S: [-123.45, 49.05],
  JDF_W: [-124.9, 48.45], VI_W: [-128.0, 50.0], HECATE_S: [-130.6, 52.3], HECATE_N: [-131.3, 54.1],
  DIXON: [-132.0, 54.6], CLARENCE: [-131.75, 55.0], ALASKA_OFF: [-134.6, 55.8], SITKA_OFF: [-135.9, 56.9],
  // Strait of Malacca
  SIN_W: [103.6, 1.15], MALACCA_S: [102.0, 2.3], KLANG_OFF: [101.15, 2.95], MALACCA_C: [100.6, 4.0],
  PENANG_OFF: [100.0, 5.5], MALACCA_N: [98.9, 6.6]
};

// Links between waypoints (both directions)
export const LINKS = [
  ['CHAN_E', 'CHAN_C'], ['CHAN_C', 'CHAN_W'], ['CHAN_W', 'USHANT'], ['USHANT', 'BISCAY'], ['BISCAY', 'FINIS'],
  ['USHANT', 'ATL_W'], ['ATL_W', 'FINIS'], ['FINIS', 'ROCA'], ['ROCA', 'STVINC'], ['STVINC', 'GIB_W'], ['GIB_W', 'GIB_E'],
  ['GIB_E', 'ALBORAN'], ['STVINC', 'MADEIRA_E'], ['ROCA', 'MADEIRA_E'], ['MADEIRA_E', 'TENERIFE_E'], ['STVINC', 'TENERIFE_E'],
  ['ATL_W', 'ICE_S'], ['USHANT', 'FAROE_S'], ['FAROE_S', 'ICE_S'], ['ICE_S', 'ICE_SW'], ['SHETLAND', 'FAROE_S'],
  ['ALBORAN', 'BALEAR_N'], ['BALEAR_N', 'LIONS'], ['LIONS', 'LIGURIA'], ['LIGURIA', 'CORSICA_N'], ['CORSICA_N', 'TYRRH_N'],
  ['TYRRH_N', 'TYRRH_C'], ['TYRRH_C', 'NAPLES_B'], ['BALEAR_N', 'SARD_S'], ['ALBORAN', 'SARD_S'], ['SARD_S', 'SICILY_CH'],
  ['TYRRH_C', 'SICILY_CH'], ['SICILY_CH', 'SICILY_S'], ['SICILY_S', 'MALTA_E'], ['MALTA_E', 'IONIAN'], ['IONIAN', 'OTRANTO'],
  ['OTRANTO', 'ADRIA_S'], ['ADRIA_S', 'ADRIA_C'], ['ADRIA_C', 'ADRIA_N'], ['IONIAN', 'MATAPAN'], ['MATAPAN', 'KYTHIRA_E'],
  ['KYTHIRA_E', 'SARONIC'], ['KYTHIRA_E', 'AEGEAN_S'], ['SARONIC', 'AEGEAN_S'], ['AEGEAN_S', 'CYCLADES_E'], ['CYCLADES_E', 'SAMOS_W'],
  ['CHAN_E', 'NSEA_S'], ['NSEA_S', 'NSEA_C'], ['NSEA_C', 'NSEA_N'], ['NSEA_C', 'NOR_SW'], ['NSEA_N', 'NOR_W'], ['NOR_W', 'BERGEN_W'],
  ['NSEA_N', 'SHETLAND'], ['BERGEN_W', 'SHETLAND'], ['NOR_SW', 'NOR_W'], ['NOR_SW', 'SKAGERRAK'], ['SKAGERRAK', 'OSLOFJ_S'],
  ['OSLOFJ_S', 'OSLOFJ_N'], ['SKAGERRAK', 'SKAGEN'], ['SKAGEN', 'KATTEGAT'], ['KATTEGAT', 'GREATBELT'], ['GREATBELT', 'FEHMARN'],
  ['FEHMARN', 'KIEL_B'], ['FEHMARN', 'BALTIC_SW'], ['BALTIC_SW', 'FALSTERBO'], ['BALTIC_SW', 'BORNHOLM'], ['FALSTERBO', 'BORNHOLM'],
  ['BORNHOLM', 'BALTIC_C'], ['BALTIC_C', 'BALTIC_N'], ['BALTIC_N', 'GULF_FIN'],
  ['FL_CAN', 'FL_E'], ['FL_E', 'NWPROV'], ['NWPROV', 'NEPROV'], ['FL_E', 'ABACO_E'], ['FL_CAN', 'ABACO_E'], ['ABACO_E', 'TURKS_N'],
  ['TURKS_N', 'PR_N'], ['PR_N', 'ANEGADA'], ['ANEGADA', 'LEEWARD'], ['LEEWARD', 'BARBADOS_N'], ['FL_E', 'FL_STRAIT'],
  ['FL_STRAIT', 'CUBA_W'], ['CUBA_W', 'YUCATAN'], ['CUBA_W', 'GULF_C'], ['YUCATAN', 'GULF_C'], ['GULF_C', 'GALV_OFF'], ['FL_STRAIT', 'GULF_C'],
  ['PUGET_N', 'JDF_E'], ['JDF_E', 'HARO'], ['HARO', 'GEORGIA_S'], ['JDF_E', 'JDF_W'], ['JDF_W', 'VI_W'], ['VI_W', 'HECATE_S'],
  ['HECATE_S', 'HECATE_N'], ['HECATE_N', 'DIXON'], ['DIXON', 'CLARENCE'], ['DIXON', 'ALASKA_OFF'], ['ALASKA_OFF', 'SITKA_OFF'],
  ['SIN_W', 'MALACCA_S'], ['MALACCA_S', 'KLANG_OFF'], ['KLANG_OFF', 'MALACCA_C'], ['MALACCA_C', 'PENANG_OFF'], ['PENANG_OFF', 'MALACCA_N']
];

// Each port joins the network at these waypoints
export const PORT_LINKS = {
  SOU: ['CHAN_C'], DVR: ['CHAN_E'], CPH: ['FALSTERBO'], KEL: ['KIEL_B'], OSL: ['OSLOFJ_N'], BGO: ['BERGEN_W'], SVG: ['NOR_W', 'NOR_SW'],
  TLL: ['GULF_FIN'], HEL: ['GULF_FIN'], RKV: ['ICE_SW'], LIS: ['ROCA'], FNC: ['MADEIRA_E'], TCI: ['TENERIFE_E'],
  MLG: ['ALBORAN', 'GIB_E'], BCN: ['BALEAR_N', 'LIONS'], PMI: ['BALEAR_N'], MRS: ['LIONS'], GOA: ['LIGURIA'], CVV: ['TYRRH_N', 'TYRRH_C'],
  NAP: ['NAPLES_B'], TRS: ['ADRIA_N'], DBV: ['ADRIA_S'], MLA: ['MALTA_E', 'SICILY_S'], PIR: ['SARONIC'], JTR: ['AEGEAN_S', 'CYCLADES_E'],
  KUS: ['SAMOS_W'], MIA: ['FL_E'], FLL: ['FL_E'], PCV: ['FL_CAN'], GLS: ['GALV_OFF'], NAS: ['NEPROV'], CZM: ['YUCATAN'],
  SJU: ['PR_N'], STT: ['ANEGADA'], SXM: ['ANEGADA', 'LEEWARD'], BGI: ['BARBADOS_N'], SEA: ['PUGET_N'], YVR: ['GEORGIA_S'],
  SIT: ['SITKA_OFF'], KTN: ['CLARENCE'], SIN: ['SIN_W'], PKL: ['KLANG_OFF'], PEN: ['PENANG_OFF'], HKT: ['MALACCA_N']
};
