// Drawing placements (era-styles spec 5.3): which subject shows where and when.
// A placement shows when the end year of the range is in [from, to] (astronomical years) and the
// era of that year draws its subject. rank 1 shows from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4.

/** First and last possible years of dated subjects; the unit test keeps each placement inside them. */
export const SUBJECT_YEARS = {
  trireme: { to: 400 },
  cog: { from: 1000, to: 1500 },
  galleon: { from: 1530, to: 1750 },
  factory: { from: 1760 },
  steamship: { from: 1807 },
  railway: { from: 1825 },
  oil_derrick: { from: 1859 },
  skyscraper: { from: 1885 },
  car: { from: 1886 },
  plane: { from: 1903 },
};

/** Last year of a placement that is still there. */
const STILL = 9999;

/** @type {Array<{ subject: string, lon: number, lat: number, from: number, to: number, rank: 1|2|3, scale?: number }>} */
export const PLACEMENTS = [
  // Antiquity
  { subject: 'trireme', lon: 25.0, lat: 37.0, from: -700, to: 400, rank: 1 }, // Aegean Sea
  { subject: 'trireme', lon: 15.5, lat: 35.5, from: -500, to: 400, rank: 2 }, // central Mediterranean
  { subject: 'temple', lon: 23.73, lat: 37.97, from: -447, to: STILL, rank: 1 }, // Parthenon, Athens
  { subject: 'temple', lon: 12.48, lat: 41.9, from: 125, to: STILL, rank: 2 }, // Pantheon, Rome
  // Castles
  { subject: 'castle', lon: 36.29, lat: 34.76, from: 1142, to: STILL, rank: 1 }, // Krak des Chevaliers
  { subject: 'castle', lon: -0.08, lat: 51.51, from: 1078, to: STILL, rank: 2 }, // Tower of London
  { subject: 'castle', lon: 134.69, lat: 34.84, from: 1609, to: STILL, rank: 1 }, // Himeji
  // Ships
  { subject: 'cog', lon: 4.0, lat: 55.0, from: 1200, to: 1500, rank: 1 }, // North Sea
  { subject: 'cog', lon: 18.0, lat: 56.0, from: 1250, to: 1500, rank: 2 }, // Baltic Sea
  { subject: 'galleon', lon: -40.0, lat: 25.0, from: 1566, to: 1750, rank: 1 }, // Spanish treasure fleet
  { subject: 'galleon', lon: -150.0, lat: 15.0, from: 1565, to: 1750, rank: 1 }, // Manila galleon
  { subject: 'steamship', lon: -35.0, lat: 45.0, from: 1838, to: STILL, rank: 1 }, // North Atlantic
  { subject: 'steamship', lon: 70.0, lat: -5.0, from: 1869, to: STILL, rank: 1 }, // Indian Ocean, after Suez
  { subject: 'steamship', lon: -160.0, lat: 25.0, from: 1867, to: STILL, rank: 2 }, // North Pacific
  // Railways
  { subject: 'railway', lon: -2.6, lat: 53.45, from: 1830, to: STILL, rank: 2 }, // Liverpool and Manchester
  { subject: 'railway', lon: -105.0, lat: 41.0, from: 1869, to: STILL, rank: 1 }, // First Transcontinental
  { subject: 'railway', lon: 90.0, lat: 55.0, from: 1904, to: STILL, rank: 1 }, // Trans-Siberian
  // Flight
  { subject: 'plane', lon: -30.0, lat: 50.0, from: 1927, to: STILL, rank: 1 }, // North Atlantic route
  { subject: 'plane', lon: 134.0, lat: -25.0, from: 1922, to: STILL, rank: 2 }, // Qantas, Australia
  { subject: 'plane', lon: 20.0, lat: 5.0, from: 1931, to: STILL, rank: 2 }, // Imperial Airways, Africa
  // Cities
  { subject: 'skyscraper', lon: -73.99, lat: 40.75, from: 1931, to: STILL, rank: 1 }, // Empire State Building
  { subject: 'skyscraper', lon: 55.27, lat: 25.2, from: 2010, to: STILL, rank: 1 }, // Burj Khalifa
  { subject: 'skyscraper', lon: 121.5, lat: 31.24, from: 1994, to: STILL, rank: 2 }, // Pudong, Shanghai
];
