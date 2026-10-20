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
  eiffel_tower: { from: 1889 },
  suez_canal: { from: 1869 },
  panama_canal: { from: 1914 },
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
  { subject: 'plane', lon: 140.5, lat: -20.7, from: 1922, to: STILL, rank: 2 }, // Qantas, Charleville to Cloncurry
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
  // The 20th century (the Pictorial era, 1900-1999): products, industry, travel and animals
  // Europe
  { subject: 'eiffel_tower', lon: 2.29, lat: 48.86, from: 1889, to: STILL, rank: 1 }, // Paris
  { subject: 'factory', lon: 7.0, lat: 51.45, from: 1850, to: STILL, rank: 1 }, // Ruhr coal and steel
  { subject: 'factory', lon: -1.9, lat: 52.48, from: 1800, to: STILL, rank: 2 }, // Birmingham, the Black Country
  { subject: 'factory', lon: 37.8, lat: 48.0, from: 1870, to: STILL, rank: 3 }, // Donbas
  { subject: 'wheat', lon: 33.0, lat: 48.5, from: 1800, to: STILL, rank: 1 }, // Ukraine
  { subject: 'oil_derrick', lon: 26.0, lat: 44.95, from: 1900, to: STILL, rank: 3 }, // Ploiesti
  { subject: 'car', lon: 7.68, lat: 45.07, from: 1899, to: STILL, rank: 3 }, // Fiat, Turin
  { subject: 'car', lon: 10.79, lat: 52.42, from: 1938, to: STILL, rank: 3 }, // Volkswagen, Wolfsburg
  { subject: 'steamship', lon: 18.0, lat: 34.0, from: 1900, to: STILL, rank: 3 }, // Mediterranean
  { subject: 'plane', lon: -3.0, lat: 47.0, from: 1919, to: STILL, rank: 3 }, // first airlines, London to Paris
  // Russia and Central Asia
  { subject: 'forest', lon: 100.0, lat: 62.0, from: 1800, to: STILL, rank: 1 }, // Siberian taiga
  { subject: 'oil_derrick', lon: 49.9, lat: 40.4, from: 1871, to: STILL, rank: 1 }, // Baku
  { subject: 'factory', lon: 59.0, lat: 53.4, from: 1932, to: STILL, rank: 2 }, // Magnitogorsk
  { subject: 'cotton', lon: 71.5, lat: 40.6, from: 1880, to: STILL, rank: 2 }, // Fergana Valley
  { subject: 'wheat', lon: 69.0, lat: 52.0, from: 1954, to: STILL, rank: 3 }, // Virgin Lands, Kazakhstan
  { subject: 'polar_bear', lon: 20.0, lat: 78.5, from: 1900, to: STILL, rank: 2 }, // Svalbard
  // Middle East
  { subject: 'oil_derrick', lon: 49.3, lat: 31.9, from: 1908, to: STILL, rank: 1 }, // Masjed Soleyman and Abadan, Persia
  { subject: 'oil_derrick', lon: 44.4, lat: 35.5, from: 1927, to: STILL, rank: 2 }, // Kirkuk
  { subject: 'oil_derrick', lon: 50.1, lat: 26.3, from: 1938, to: STILL, rank: 1 }, // Dammam, Arabia
  { subject: 'oil_derrick', lon: 47.9, lat: 28.9, from: 1938, to: STILL, rank: 3 }, // Burgan, Kuwait
  { subject: 'camel', lon: 44.0, lat: 21.0, from: 1900, to: STILL, rank: 3 }, // Arabia
  { subject: 'suez_canal', lon: 32.35, lat: 30.6, from: 1869, to: STILL, rank: 1 }, // Suez Canal
  { subject: 'railway', lon: 37.0, lat: 37.0, from: 1940, to: STILL, rank: 3 }, // Berlin-Baghdad railway (done 1940)
  { subject: 'plane', lon: 60.0, lat: 22.0, from: 1929, to: STILL, rank: 2 }, // Imperial Airways and KLM to India
  // South Asia
  { subject: 'tea', lon: 93.0, lat: 26.6, from: 1839, to: STILL, rank: 1 }, // Assam
  { subject: 'tea', lon: 80.75, lat: 7.0, from: 1867, to: STILL, rank: 2 }, // Ceylon
  { subject: 'railway', lon: 78.0, lat: 22.0, from: 1853, to: STILL, rank: 2 }, // Indian railways
  { subject: 'elephant', lon: 76.0, lat: 15.0, from: 1900, to: STILL, rank: 2 }, // Mysore
  { subject: 'cotton', lon: 73.0, lat: 21.0, from: 1860, to: STILL, rank: 3 }, // Gujarat and Bombay mills
  { subject: 'factory', lon: 86.2, lat: 22.8, from: 1912, to: STILL, rank: 3 }, // Tata steel, Jamshedpur
  // East and Southeast Asia
  { subject: 'forest', lon: 114.5, lat: 1.0, from: 1800, to: STILL, rank: 3 }, // Borneo
  { subject: 'factory', lon: 135.5, lat: 34.69, from: 1880, to: STILL, rank: 1 }, // Osaka, the Manchester of the East
  { subject: 'car', lon: 137.15, lat: 35.08, from: 1937, to: STILL, rank: 3 }, // Toyota
  { subject: 'tea', lon: 118.0, lat: 27.0, from: 1800, to: STILL, rank: 2 }, // Fujian
  { subject: 'pagoda', lon: 114.36, lat: 34.8, from: 1049, to: STILL, rank: 2 }, // Iron Pagoda, Kaifeng
  { subject: 'sheep', lon: 112.0, lat: 45.5, from: 1800, to: STILL, rank: 2 }, // Mongolian herds
  { subject: 'elephant', lon: 98.5, lat: 18.8, from: 1800, to: STILL, rank: 3 }, // teak elephants, Burma and Siam
  { subject: 'sugar_cane', lon: 123.0, lat: 10.4, from: 1850, to: STILL, rank: 2 }, // Negros, Philippines
  { subject: 'factory', lon: 121.47, lat: 31.23, from: 1895, to: STILL, rank: 3 }, // Shanghai cotton mills
  { subject: 'railway', lon: 123.0, lat: 41.0, from: 1906, to: STILL, rank: 2 }, // South Manchuria Railway
  { subject: 'rubber', lon: 101.7, lat: 3.6, from: 1898, to: STILL, rank: 1 }, // Malaya
  { subject: 'rubber', lon: 106.6, lat: 11.6, from: 1910, to: STILL, rank: 2 }, // Cochinchina
  { subject: 'oil_derrick', lon: 116.8, lat: -1.2, from: 1897, to: STILL, rank: 2 }, // Balikpapan, Borneo
  { subject: 'coffee', lon: 110.0, lat: -7.3, from: 1800, to: STILL, rank: 3 }, // Java
  { subject: 'steamship', lon: 150.0, lat: 30.0, from: 1900, to: STILL, rank: 3 }, // NYK liners, Japan to America
  { subject: 'plane', lon: 175.0, lat: 15.0, from: 1935, to: STILL, rank: 2 }, // Pan Am China Clipper
  // Africa
  { subject: 'forest', lon: 24.0, lat: 1.5, from: 1800, to: STILL, rank: 1 }, // Congo rainforest
  { subject: 'camel', lon: 5.0, lat: 23.0, from: 1800, to: STILL, rank: 1 }, // Saharan caravans
  { subject: 'cotton', lon: 31.0, lat: 30.9, from: 1820, to: STILL, rank: 3 }, // Nile Delta
  { subject: 'cotton', lon: 33.3, lat: 14.4, from: 1925, to: STILL, rank: 2 }, // Gezira Scheme, Sudan
  { subject: 'railway', lon: 32.5, lat: 18.5, from: 1898, to: STILL, rank: 3 }, // Sudan railway (Cape to Cairo)
  { subject: 'coffee', lon: 37.5, lat: 7.0, from: 1800, to: STILL, rank: 3 }, // Ethiopia
  { subject: 'elephant', lon: 38.5, lat: -3.0, from: 1800, to: STILL, rank: 1 }, // Tsavo, Kenya
  { subject: 'tea', lon: 35.3, lat: -0.4, from: 1924, to: STILL, rank: 3 }, // Kericho, Kenya
  { subject: 'rubber', lon: 22.0, lat: -1.0, from: 1890, to: 1910, rank: 2 }, // Congo Free State rubber
  { subject: 'rubber', lon: -10.4, lat: 6.4, from: 1926, to: STILL, rank: 3 }, // Firestone, Liberia
  { subject: 'oil_derrick', lon: 6.3, lat: 4.75, from: 1956, to: STILL, rank: 2 }, // Oloibiri, Nigeria
  { subject: 'oil_derrick', lon: 19.8, lat: 28.9, from: 1959, to: STILL, rank: 2 }, // Zelten, Libya
  { subject: 'mine', lon: 28.2, lat: -12.8, from: 1928, to: STILL, rank: 2 }, // Copperbelt
  { subject: 'railway', lon: 28.5, lat: -17.5, from: 1905, to: STILL, rank: 2 }, // Victoria Falls Bridge (Cape to Cairo)
  { subject: 'mine', lon: 28.0, lat: -26.2, from: 1886, to: STILL, rank: 1 }, // Witwatersrand gold
  { subject: 'mine', lon: 24.77, lat: -28.74, from: 1871, to: STILL, rank: 3 }, // Kimberley diamonds
  { subject: 'mine', lon: -6.9, lat: 32.9, from: 1921, to: STILL, rank: 3 }, // Khouribga phosphates
  { subject: 'sheep', lon: 22.5, lat: -32.0, from: 1850, to: STILL, rank: 3 }, // Karoo wool
  // North America
  { subject: 'forest', lon: -92.0, lat: 56.0, from: 1800, to: STILL, rank: 1 }, // Canadian boreal forest
  { subject: 'skyscraper', lon: -74.01, lat: 40.71, from: 1902, to: 1930, rank: 1 }, // Flatiron and Woolworth, New York
  { subject: 'skyscraper', lon: -87.63, lat: 41.88, from: 1885, to: STILL, rank: 2 }, // Chicago
  { subject: 'car', lon: -83.05, lat: 42.33, from: 1903, to: STILL, rank: 1 }, // Ford, Detroit
  { subject: 'factory', lon: -80.0, lat: 40.44, from: 1875, to: STILL, rank: 2 }, // Pittsburgh steel
  { subject: 'oil_derrick', lon: -94.1, lat: 30.0, from: 1901, to: STILL, rank: 1 }, // Spindletop, Texas
  { subject: 'oil_derrick', lon: -96.0, lat: 36.1, from: 1901, to: STILL, rank: 3 }, // Tulsa, Oklahoma
  { subject: 'oil_derrick', lon: -118.2, lat: 33.9, from: 1892, to: STILL, rank: 3 }, // Los Angeles
  { subject: 'oil_derrick', lon: -113.6, lat: 53.3, from: 1947, to: STILL, rank: 3 }, // Leduc, Alberta
  { subject: 'oil_derrick', lon: -97.9, lat: 22.2, from: 1901, to: STILL, rank: 2 }, // Tampico, Mexico
  { subject: 'cattle', lon: -100.0, lat: 32.5, from: 1850, to: STILL, rank: 2 }, // Texas
  { subject: 'wheat', lon: -98.5, lat: 38.5, from: 1870, to: STILL, rank: 2 }, // Kansas
  { subject: 'wheat', lon: -104.0, lat: 51.0, from: 1890, to: STILL, rank: 1 }, // Canadian prairies
  { subject: 'railway', lon: -118.0, lat: 51.3, from: 1885, to: STILL, rank: 2 }, // Canadian Pacific, Rogers Pass
  { subject: 'cotton', lon: -90.0, lat: 33.5, from: 1800, to: STILL, rank: 1 }, // Mississippi Delta
  { subject: 'mine', lon: -139.4, lat: 64.06, from: 1896, to: 1910, rank: 2 }, // Klondike gold rush
  { subject: 'polar_bear', lon: -75.0, lat: 74.0, from: 1900, to: STILL, rank: 1 }, // Baffin Bay
  { subject: 'panama_canal', lon: -79.7, lat: 9.1, from: 1914, to: STILL, rank: 1 }, // Panama Canal
  { subject: 'sugar_cane', lon: -79.0, lat: 22.0, from: 1800, to: STILL, rank: 2 }, // Cuba
  { subject: 'coffee', lon: -90.5, lat: 14.6, from: 1860, to: STILL, rank: 3 }, // Guatemala
  { subject: 'sugar_cane', lon: -157.0, lat: 20.8, from: 1850, to: STILL, rank: 2 }, // Hawaii
  // South America
  { subject: 'forest', lon: -65.0, lat: -8.0, from: 1800, to: STILL, rank: 1 }, // Amazon rainforest
  { subject: 'coffee', lon: -47.5, lat: -21.5, from: 1830, to: STILL, rank: 1 }, // Sao Paulo
  { subject: 'coffee', lon: -75.6, lat: 5.0, from: 1870, to: STILL, rank: 2 }, // Antioquia, Colombia
  { subject: 'skyscraper', lon: -46.63, lat: -23.55, from: 1929, to: STILL, rank: 3 }, // Martinelli Building, Sao Paulo
  { subject: 'oil_derrick', lon: -71.2, lat: 10.2, from: 1914, to: STILL, rank: 2 }, // Lake Maracaibo, Venezuela
  { subject: 'rubber', lon: -60.0, lat: -3.1, from: 1879, to: 1912, rank: 1 }, // Amazon rubber boom, Manaus
  { subject: 'cattle', lon: -61.0, lat: -35.5, from: 1850, to: STILL, rank: 1 }, // Pampas
  { subject: 'sheep', lon: -69.0, lat: -46.0, from: 1880, to: STILL, rank: 2 }, // Patagonia
  { subject: 'mine', lon: -68.9, lat: -22.3, from: 1915, to: STILL, rank: 2 }, // Chuquicamata copper
  { subject: 'mine', lon: -66.0, lat: -18.5, from: 1900, to: STILL, rank: 3 }, // Bolivian tin
  { subject: 'steamship', lon: -30.0, lat: -25.0, from: 1900, to: STILL, rank: 2 }, // South Atlantic, to Buenos Aires
  { subject: 'plane', lon: -28.0, lat: 0.0, from: 1930, to: STILL, rank: 1 }, // Aeropostale, Dakar to Natal
  { subject: 'plane', lon: -76.0, lat: -18.0, from: 1929, to: STILL, rank: 3 }, // Panagra, the west coast
  // Oceania and Antarctica
  { subject: 'kangaroo', lon: 123.5, lat: -25.0, from: 1800, to: STILL, rank: 1 }, // the Outback
  { subject: 'kangaroo', lon: 143.0, lat: -26.0, from: 1800, to: STILL, rank: 3 }, // Queensland
  { subject: 'sheep', lon: 146.0, lat: -33.0, from: 1820, to: STILL, rank: 1 }, // New South Wales wool
  { subject: 'sheep', lon: 171.5, lat: -43.8, from: 1850, to: STILL, rank: 1 }, // Canterbury, New Zealand
  { subject: 'mine', lon: 121.47, lat: -30.75, from: 1893, to: STILL, rank: 2 }, // Kalgoorlie gold
  { subject: 'railway', lon: 130.0, lat: -30.6, from: 1917, to: STILL, rank: 2 }, // Trans-Australian Railway
  { subject: 'cattle', lon: 145.0, lat: -21.0, from: 1860, to: STILL, rank: 3 }, // Queensland
  { subject: 'sugar_cane', lon: 146.5, lat: -19.0, from: 1870, to: STILL, rank: 3 }, // Queensland
  { subject: 'steamship', lon: 100.0, lat: -35.0, from: 1900, to: STILL, rank: 2 }, // liners to Australia
  { subject: 'penguin', lon: -60.0, lat: -66.0, from: 1900, to: STILL, rank: 1 }, // Antarctic Peninsula
  { subject: 'penguin', lon: 140.0, lat: -67.0, from: 1900, to: STILL, rank: 2 }, // Adelie Land
];
