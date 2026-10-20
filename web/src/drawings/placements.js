// Drawing placements (era-styles spec 5.3): which subject shows where and when.
// A placement shows when the end year of the range is in [from, to] (astronomical years) and the
// era of that year draws its subject. rank 1 shows from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4.

/** First and last possible years of dated subjects; the unit test keeps each placement inside them. */
export const SUBJECT_YEARS = {
  trireme: { to: 400 },
  cog: { from: 1000, to: 1500 },
  caravel: { from: 1440, to: 1650 },
  galleon: { from: 1530, to: 1750 },
  fluyt: { from: 1595 },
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
  { subject: 'japanese_castle', lon: 134.69, lat: 34.84, from: 1609, to: STILL, rank: 1 }, // Himeji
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
  // Early modern (the Blaeu era, 1500-1799): sea set pieces of the atlases
  { subject: 'compass_rose', lon: -25.0, lat: 36.0, from: 1500, to: 1799, rank: 1, scale: 0.75 }, // North Atlantic, by the Azores
  { subject: 'compass_rose', lon: -20.0, lat: -26.0, from: 1500, to: 1799, rank: 1, scale: 0.75 }, // South Atlantic
  { subject: 'compass_rose', lon: 80.0, lat: -24.0, from: 1500, to: 1799, rank: 1, scale: 0.75 }, // Indian Ocean
  { subject: 'compass_rose', lon: -128.0, lat: -8.0, from: 1500, to: 1799, rank: 1, scale: 0.75 }, // Pacific Ocean
  { subject: 'sea_monster', lon: -22.0, lat: 56.0, from: 1500, to: 1799, rank: 1 }, // off Iceland (Carta marina)
  { subject: 'sea_monster', lon: 58.0, lat: -38.0, from: 1500, to: 1799, rank: 2 }, // southern Indian Ocean
  { subject: 'sea_monster', lon: -100.0, lat: -40.0, from: 1500, to: 1799, rank: 1 }, // South Pacific
  { subject: 'sea_monster', lon: 160.0, lat: 30.0, from: 1500, to: 1799, rank: 3 }, // North Pacific
  { subject: 'whale', lon: 8.0, lat: 76.0, from: 1611, to: 1799, rank: 2 }, // Spitsbergen whaling
  { subject: 'whale', lon: -57.0, lat: 64.0, from: 1719, to: 1799, rank: 2 }, // Davis Strait whaling
  { subject: 'whale', lon: -56.5, lat: 51.7, from: 1530, to: 1620, rank: 3 }, // Strait of Belle Isle, Red Bay (Basque whalers)
  { subject: 'whale', lon: 150.0, lat: 50.0, from: 1639, to: 1799, rank: 3 }, // Sea of Okhotsk (Russians on its coast from 1639)
  // Early modern ships
  { subject: 'caravel', lon: -22.0, lat: 12.0, from: 1500, to: 1600, rank: 1 }, // Portuguese, Guinea coast
  { subject: 'caravel', lon: 12.0, lat: -38.0, from: 1500, to: 1550, rank: 2 }, // round the Cape
  { subject: 'caravel', lon: -30.0, lat: -5.0, from: 1500, to: 1600, rank: 3 }, // to Brazil
  { subject: 'galleon', lon: -10.0, lat: 45.0, from: 1530, to: 1750, rank: 2 }, // Bay of Biscay
  { subject: 'galleon', lon: 45.0, lat: -20.0, from: 1530, to: 1750, rank: 2 }, // Portuguese India route
  { subject: 'galleon', lon: -80.0, lat: 15.0, from: 1530, to: 1750, rank: 1 }, // Caribbean, Spanish Main
  { subject: 'fluyt', lon: 4.0, lat: 56.0, from: 1595, to: 1799, rank: 2 }, // North Sea
  { subject: 'fluyt', lon: 22.0, lat: -40.0, from: 1602, to: 1799, rank: 1 }, // VOC, Cape of Good Hope
  { subject: 'fluyt', lon: 88.0, lat: -12.0, from: 1602, to: 1799, rank: 1 }, // VOC, Indian Ocean to Batavia
  { subject: 'fluyt', lon: 125.0, lat: 25.0, from: 1609, to: 1799, rank: 2 }, // VOC, to Hirado (Dejima from 1641)
  { subject: 'fluyt', lon: 110.0, lat: -28.0, from: 1616, to: 1799, rank: 2 }, // off New Holland (Hartog)
  { subject: 'fluyt', lon: -55.0, lat: 40.0, from: 1614, to: 1799, rank: 3 }, // to New Netherland
  // Early modern Europe
  { subject: 'windmill', lon: 4.9, lat: 52.6, from: 1500, to: 1799, rank: 1 }, // Holland
  { subject: 'windmill', lon: -3.4, lat: 39.4, from: 1500, to: 1799, rank: 3 }, // La Mancha
  { subject: 'cathedral', lon: 2.35, lat: 48.85, from: 1260, to: STILL, rank: 3 }, // Notre-Dame, Paris
  { subject: 'cathedral', lon: -5.99, lat: 37.39, from: 1506, to: STILL, rank: 3 }, // Seville Cathedral
  { subject: 'cathedral', lon: 4.4, lat: 51.22, from: 1521, to: STILL, rank: 3 }, // Antwerp Cathedral
  { subject: 'castle', lon: 37.62, lat: 55.75, from: 1495, to: STILL, rank: 1 }, // Moscow Kremlin
  { subject: 'castle', lon: 14.4, lat: 50.09, from: 1500, to: STILL, rank: 3 }, // Prague Castle
  { subject: 'fort', lon: 14.51, lat: 35.9, from: 1566, to: STILL, rank: 3 }, // Valletta
  { subject: 'forest', lon: 10.5, lat: 50.6, from: 1500, to: 1799, rank: 3 }, // Thuringian Forest
  { subject: 'mountains', lon: 9.5, lat: 46.5, from: 1500, to: 1799, rank: 3 }, // Alps
  // Ottoman, Safavid and Mughal lands, India
  { subject: 'mosque', lon: 28.96, lat: 41.02, from: 1557, to: STILL, rank: 1 }, // Suleymaniye, Istanbul
  { subject: 'mosque', lon: 18.43, lat: 43.86, from: 1531, to: STILL, rank: 3 }, // Gazi Husrev-beg, Sarajevo
  { subject: 'mosque', lon: 31.26, lat: 30.05, from: 972, to: STILL, rank: 3 }, // Al-Azhar, Cairo
  { subject: 'mosque', lon: 51.68, lat: 32.65, from: 1629, to: STILL, rank: 1 }, // Shah Mosque, Isfahan
  { subject: 'mosque', lon: 66.98, lat: 39.65, from: 1660, to: STILL, rank: 2 }, // Tilya-Kori Mosque, Registan, Samarkand
  { subject: 'mosque', lon: 77.23, lat: 28.65, from: 1656, to: STILL, rank: 1 }, // Jama Masjid, Delhi
  { subject: 'mosque', lon: 74.31, lat: 31.59, from: 1673, to: STILL, rank: 3 }, // Badshahi Mosque, Lahore
  { subject: 'mountains', lon: 44.0, lat: 42.6, from: 1500, to: 1799, rank: 3 }, // Caucasus
  { subject: 'camel', lon: 45.0, lat: 23.5, from: 1500, to: 1799, rank: 2 }, // Arabia
  { subject: 'camel', lon: 60.0, lat: 37.0, from: 1500, to: 1799, rank: 3 }, // Persia to Bukhara
  { subject: 'elephant', lon: 77.5, lat: 19.0, from: 1500, to: 1799, rank: 2 }, // Deccan
  { subject: 'rhinoceros', lon: 91.5, lat: 26.2, from: 1500, to: 1799, rank: 3 }, // Assam
  { subject: 'spice_tree', lon: 75.8, lat: 11.3, from: 1500, to: 1799, rank: 2 }, // pepper, Malabar coast
  { subject: 'spice_tree', lon: 80.5, lat: 7.3, from: 1500, to: 1799, rank: 3 }, // cinnamon, Ceylon
  { subject: 'cathedral', lon: 73.91, lat: 15.5, from: 1619, to: STILL, rank: 3 }, // Se Cathedral, Goa
  // East and Southeast Asia, Siberia
  { subject: 'pagoda', lon: 118.78, lat: 32.03, from: 1431, to: 1856, rank: 1 }, // Porcelain Tower, Nanjing
  { subject: 'pagoda', lon: 116.4, lat: 39.9, from: 1500, to: 1799, rank: 2 }, // Peking
  { subject: 'pagoda', lon: 135.75, lat: 34.98, from: 1644, to: STILL, rank: 3 }, // To-ji, Kyoto
  { subject: 'pagoda', lon: 100.57, lat: 14.35, from: 1500, to: 1767, rank: 2 }, // Ayutthaya
  { subject: 'mountains', lon: 86.0, lat: 30.0, from: 1500, to: 1799, rank: 2 }, // Himalaya
  { subject: 'yurt', lon: 103.0, lat: 47.0, from: 1500, to: 1799, rank: 1 }, // Mongolia
  { subject: 'yurt', lon: 68.0, lat: 48.0, from: 1500, to: 1799, rank: 2 }, // Kazakh steppe
  { subject: 'forest', lon: 78.0, lat: 60.0, from: 1500, to: 1799, rank: 1 }, // Siberian taiga (sable furs)
  { subject: 'forest', lon: 115.0, lat: 60.0, from: 1500, to: 1799, rank: 3 }, // Yakutia
  { subject: 'elephant', lon: 99.0, lat: 18.5, from: 1500, to: 1799, rank: 3 }, // Siam and Burma
  { subject: 'spice_tree', lon: 127.4, lat: 0.8, from: 1500, to: 1799, rank: 1 }, // cloves, Moluccas
  { subject: 'spice_tree', lon: 101.5, lat: -0.5, from: 1500, to: 1799, rank: 3 }, // pepper, Sumatra
  { subject: 'fort', lon: 102.25, lat: 2.19, from: 1512, to: 1807, rank: 3 }, // A Famosa, Malacca
  { subject: 'fort', lon: 106.8, lat: -6.13, from: 1619, to: 1799, rank: 1 }, // Batavia
  { subject: 'fort', lon: 120.97, lat: 14.59, from: 1571, to: STILL, rank: 1 }, // Intramuros, Manila
  { subject: 'fort', lon: 120.16, lat: 23.0, from: 1624, to: 1662, rank: 3 }, // Fort Zeelandia, Formosa
  // Africa
  { subject: 'pyramid', lon: 31.13, lat: 29.98, from: -2560, to: STILL, rank: 1 }, // Giza
  { subject: 'camel', lon: 1.0, lat: 21.0, from: 1500, to: 1799, rank: 1 }, // Saharan caravans
  { subject: 'lion', lon: -4.0, lat: 33.6, from: 1500, to: 1799, rank: 1 }, // Barbary lion, Morocco
  { subject: 'lion', lon: 10.0, lat: 13.0, from: 1500, to: 1799, rank: 3 }, // Sahel
  { subject: 'mountains', lon: 38.6, lat: 11.0, from: 1500, to: 1799, rank: 3 }, // Ethiopian Highlands
  { subject: 'fort', lon: -1.35, lat: 5.08, from: 1482, to: STILL, rank: 1 }, // Elmina
  { subject: 'palm', lon: -11.0, lat: 9.0, from: 1500, to: 1799, rank: 3 }, // Guinea coast
  { subject: 'elephant', lon: 21.0, lat: -2.0, from: 1500, to: 1799, rank: 1 }, // Congo
  { subject: 'rhinoceros', lon: 26.0, lat: -20.0, from: 1500, to: 1799, rank: 1 }, // southern Africa
  { subject: 'fort', lon: 39.68, lat: -4.06, from: 1593, to: STILL, rank: 1 }, // Fort Jesus, Mombasa
  { subject: 'fort', lon: 18.43, lat: -33.93, from: 1666, to: STILL, rank: 2 }, // Castle of Good Hope
  { subject: 'lion', lon: 23.0, lat: -29.0, from: 1500, to: 1799, rank: 3 }, // Karoo
  { subject: 'palm', lon: 46.9, lat: -19.0, from: 1500, to: 1799, rank: 3 }, // Madagascar
  { subject: 'sugar_cane', lon: 6.6, lat: 0.3, from: 1500, to: 1600, rank: 3 }, // Sao Tome (sugar boom of the 1500s)
  // The Americas
  { subject: 'beaver', lon: -82.0, lat: 53.0, from: 1668, to: 1799, rank: 1 }, // Hudson Bay fur trade (Nonsuch, 1668)
  { subject: 'beaver', lon: -95.0, lat: 47.0, from: 1650, to: 1799, rank: 2 }, // Great Lakes fur trade
  { subject: 'fort', lon: -71.21, lat: 46.81, from: 1608, to: STILL, rank: 1 }, // Quebec
  { subject: 'fort', lon: -74.01, lat: 40.7, from: 1625, to: 1790, rank: 3 }, // Fort Amsterdam, New York
  { subject: 'fort', lon: -81.31, lat: 29.9, from: 1695, to: STILL, rank: 3 }, // Castillo de San Marcos
  { subject: 'forest', lon: -84.0, lat: 38.0, from: 1500, to: 1799, rank: 1 }, // eastern woodlands
  { subject: 'cathedral', lon: -99.13, lat: 19.43, from: 1656, to: STILL, rank: 1 }, // Mexico City Cathedral
  { subject: 'fort', lon: -82.36, lat: 23.15, from: 1589, to: STILL, rank: 2 }, // El Morro, Havana
  { subject: 'sugar_cane', lon: -70.5, lat: 19.0, from: 1516, to: 1799, rank: 2 }, // Hispaniola
  { subject: 'sugar_cane', lon: -59.6, lat: 13.1, from: 1640, to: 1799, rank: 3 }, // Barbados
  { subject: 'fort', lon: -75.55, lat: 10.42, from: 1536, to: STILL, rank: 3 }, // Cartagena de Indias
  { subject: 'sugar_cane', lon: -36.0, lat: -8.5, from: 1535, to: 1799, rank: 1 }, // Pernambuco
  { subject: 'palm', lon: -40.0, lat: -14.0, from: 1500, to: 1799, rank: 3 }, // Bahia
  { subject: 'forest', lon: -62.0, lat: -5.0, from: 1500, to: 1799, rank: 1 }, // Amazon
  { subject: 'llama', lon: -71.0, lat: -14.0, from: 1500, to: 1799, rank: 1 }, // Peru
  { subject: 'llama', lon: -66.0, lat: -21.0, from: 1500, to: 1799, rank: 3 }, // Upper Peru (Potosi)
  { subject: 'mountains', lon: -69.0, lat: -28.0, from: 1500, to: 1799, rank: 1 }, // Andes
  { subject: 'cathedral', lon: -77.03, lat: -12.05, from: 1535, to: STILL, rank: 3 }, // Lima Cathedral
  // Oceania
  { subject: 'palm', lon: 134.0, lat: -13.5, from: 1623, to: 1799, rank: 1 }, // Arnhem Land (Carstenszoon)
  { subject: 'forest', lon: 147.0, lat: -32.0, from: 1770, to: 1799, rank: 1 }, // eastern New Holland (Cook, 1770)
  { subject: 'palm', lon: -149.5, lat: -17.6, from: 1767, to: 1799, rank: 2 }, // Tahiti (Wallis, Cook)
];
