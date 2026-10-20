// Drawing placements (era-styles spec 5.3): which subject shows where and when.
// A placement shows when the end year of the range is in [from, to] (astronomical years) and the
// era of that year draws its subject. rank 1 shows from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4.

/** First and last possible years of dated subjects; the unit test keeps each placement inside them. */
export const SUBJECT_YEARS = {
  ziggurat: { to: -100 },
  olmec_head: { from: -1500, to: -300 },
  phoenician_ship: { from: -1550, to: -145 },
  outrigger: { from: -1500 },
  stupa: { from: -500 },
  geoglyph: { from: -500 },
  rock_tomb: { from: -99 },
  apadana: { from: -559, to: -329 },
  great_wall: { from: -700 },
  trireme: { from: -700, to: 400 },
  milestone: { from: -311 },
  terracotta_warrior: { from: -246 },
  amphitheatre: { from: -70 },
  nubian_pyramids: { from: -750 },
  stele: { from: 200 },
  longship: { from: 793, to: 1100 },
  cog: { from: 1000, to: 1500 },
  mongol_rider: { from: 1206, to: 1368 },
  junk_treasure: { from: 1405, to: 1433 },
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
  telegraph_cable: { from: 1850 },
  crystal_palace: { from: 1851, to: 1936 },
  brooklyn_bridge: { from: 1883 },
  statue_of_liberty: { from: 1886 },
  // Today (2000 on)
  hydro_dam: { from: 1882 },
  research_station: { from: 1904 },
  radio_telescope: { from: 1937 },
  container_port: { from: 1956 },
  container_ship: { from: 1956 },
  cable_bridge: { from: 1956 },
  launch_site: { from: 1957 },
  bullet_train: { from: 1964 },
  opera_house: { from: 1973 },
  solar_park: { from: 1982 },
  wind_farm: { from: 1980 },
  offshore_wind: { from: 1991 },
  pudong: { from: 2015 },
  burj_khalifa: { from: 2010 },
};

/** Last year of a placement that is still there. */
const STILL = 9999;

/** @type {Array<{ subject: string, lon: number, lat: number, from: number, to: number, rank: 1|2|3, scale?: number }>} */
export const PLACEMENTS = [
  // Antiquity
  { subject: 'trireme', lon: 25.0, lat: 37.0, from: -700, to: 400, rank: 1 }, // Aegean Sea
  { subject: 'trireme', lon: 15.5, lat: 35.5, from: -500, to: 400, rank: 2 }, // central Mediterranean
  { subject: 'temple', lon: 23.73, lat: 37.97, from: -437, to: STILL, rank: 1 }, // Parthenon, Athens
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
  { subject: 'plane', lon: -30.0, lat: 50.0, from: 1927, to: 1999, rank: 1 }, // North Atlantic route
  { subject: 'plane', lon: 140.5, lat: -20.7, from: 1922, to: 1999, rank: 2 }, // Qantas, Charleville to Cloncurry
  { subject: 'plane', lon: 20.0, lat: 5.0, from: 1931, to: 1999, rank: 2 }, // Imperial Airways, Africa
  // Cities
  { subject: 'skyscraper', lon: -73.99, lat: 40.75, from: 1931, to: STILL, rank: 1 }, // Empire State Building
  { subject: 'burj_khalifa', lon: 55.27, lat: 25.2, from: 2010, to: STILL, rank: 1 }, // Burj Khalifa, Dubai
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
  { subject: 'plane', lon: -3.0, lat: 47.0, from: 1919, to: 1999, rank: 3 }, // first airlines, London to Paris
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
  { subject: 'plane', lon: 60.0, lat: 22.0, from: 1929, to: 1999, rank: 2 }, // Imperial Airways and KLM to India
  // South Asia
  { subject: 'tea', lon: 93.0, lat: 26.6, from: 1839, to: STILL, rank: 1 }, // Assam
  { subject: 'tea', lon: 80.75, lat: 7.0, from: 1867, to: STILL, rank: 2 }, // Ceylon
  { subject: 'railway', lon: 78.0, lat: 22.0, from: 1853, to: STILL, rank: 2 }, // Indian railways
  { subject: 'elephant', lon: 76.6, lat: 12.3, from: 1900, to: STILL, rank: 2 }, // Mysore
  { subject: 'cotton', lon: 73.0, lat: 21.0, from: 1860, to: STILL, rank: 3 }, // Gujarat and Bombay mills
  { subject: 'factory', lon: 86.2, lat: 22.8, from: 1912, to: STILL, rank: 3 }, // Tata steel, Jamshedpur
  // East and Southeast Asia
  { subject: 'forest', lon: 114.5, lat: 1.0, from: 1800, to: STILL, rank: 3 }, // Borneo
  { subject: 'factory', lon: 135.5, lat: 34.69, from: 1880, to: STILL, rank: 1 }, // Osaka, the Manchester of the East
  { subject: 'car', lon: 137.15, lat: 35.08, from: 1937, to: STILL, rank: 3 }, // Toyota
  { subject: 'tea', lon: 118.0, lat: 27.0, from: 1800, to: STILL, rank: 2 }, // Fujian
  { subject: 'pagoda', lon: 114.36, lat: 34.8, from: 1900, to: STILL, rank: 2 }, // Iron Pagoda, Kaifeng (Pictorial only: no second Blaeu pagoda)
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
  { subject: 'plane', lon: 175.0, lat: 15.0, from: 1935, to: 1999, rank: 2 }, // Pan Am China Clipper
  // Africa
  { subject: 'forest', lon: 24.0, lat: 1.5, from: 1800, to: STILL, rank: 1 }, // Congo rainforest
  { subject: 'camel', lon: 5.0, lat: 23.0, from: 1800, to: STILL, rank: 1 }, // Saharan caravans
  { subject: 'cotton', lon: 31.0, lat: 30.9, from: 1820, to: STILL, rank: 3 }, // Nile Delta
  { subject: 'cotton', lon: 33.3, lat: 14.4, from: 1925, to: STILL, rank: 2 }, // Gezira Scheme, Sudan
  { subject: 'railway', lon: 33.5, lat: 19.3, from: 1898, to: STILL, rank: 3 }, // Sudan railway (Cape to Cairo)
  { subject: 'coffee', lon: 37.5, lat: 7.0, from: 1800, to: STILL, rank: 3 }, // Ethiopia
  { subject: 'elephant', lon: 38.5, lat: -3.0, from: 1800, to: STILL, rank: 1 }, // Tsavo, Kenya
  { subject: 'tea', lon: 35.3, lat: -0.4, from: 1924, to: STILL, rank: 3 }, // Kericho, Kenya
  { subject: 'rubber', lon: 22.0, lat: -1.0, from: 1890, to: 1910, rank: 2 }, // Congo Free State rubber
  { subject: 'rubber', lon: -10.4, lat: 6.4, from: 1926, to: STILL, rank: 3 }, // Firestone, Liberia
  { subject: 'oil_derrick', lon: 6.3, lat: 4.75, from: 1956, to: STILL, rank: 2 }, // Oloibiri, Nigeria
  { subject: 'oil_derrick', lon: 19.8, lat: 28.9, from: 1959, to: STILL, rank: 2 }, // Zelten, Libya
  { subject: 'mine', lon: 28.2, lat: -12.8, from: 1928, to: STILL, rank: 2 }, // Copperbelt
  { subject: 'railway', lon: 25.86, lat: -17.93, from: 1905, to: STILL, rank: 2 }, // Victoria Falls Bridge (Cape to Cairo)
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
  { subject: 'cotton', lon: -90.0, lat: 33.5, from: 1835, to: STILL, rank: 1 }, // Mississippi Delta (cleared for cotton from the 1830s)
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
  { subject: 'plane', lon: -28.0, lat: 0.0, from: 1930, to: 1999, rank: 1 }, // Aeropostale, Dakar to Natal
  { subject: 'plane', lon: -76.0, lat: -18.0, from: 1929, to: 1999, rank: 3 }, // Panagra, the west coast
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
  // The Middle Ages (the Mappa mundi era, 500-1499): wind heads and sea monsters of the mappae mundi
  { subject: 'wind_head', lon: -33.0, lat: 38.0, from: 500, to: 1499, rank: 1 }, // North Atlantic
  { subject: 'wind_head', lon: -22.0, lat: -36.0, from: 500, to: 1499, rank: 1 }, // South Atlantic
  { subject: 'wind_head', lon: 72.0, lat: -36.0, from: 500, to: 1499, rank: 1 }, // southern Indian Ocean
  { subject: 'wind_head', lon: -165.0, lat: 30.0, from: 500, to: 1499, rank: 1 }, // North Pacific
  { subject: 'wind_head', lon: -115.0, lat: -32.0, from: 500, to: 1499, rank: 2 }, // South Pacific
  { subject: 'wind_head', lon: 112.0, lat: -38.0, from: 500, to: 1499, rank: 2 }, // south of New Holland
  { subject: 'wind_head', lon: -45.0, lat: -44.0, from: 500, to: 1499, rank: 2 }, // south-west Atlantic
  { subject: 'sea_monster', lon: -26.0, lat: 20.0, from: 500, to: 1499, rank: 1 }, // the Sea of Darkness, off Africa
  { subject: 'sea_monster', lon: 62.0, lat: -12.0, from: 500, to: 1499, rank: 2 }, // Indian Ocean
  { subject: 'sea_monster', lon: 163.0, lat: -40.0, from: 500, to: 1499, rank: 1 }, // Tasman Sea
  { subject: 'sea_monster', lon: -140.0, lat: 5.0, from: 500, to: 1499, rank: 2 }, // central Pacific
  { subject: 'sea_monster', lon: -62.0, lat: 30.0, from: 500, to: 1499, rank: 2 }, // Sargasso Sea
  { subject: 'sea_monster', lon: -36.0, lat: -14.0, from: 500, to: 1499, rank: 2 }, // off Brazil
  { subject: 'sea_monster', lon: 2.0, lat: 69.0, from: 500, to: 1499, rank: 3 }, // Norwegian Sea
  // Medieval ships
  { subject: 'longship', lon: 3.0, lat: 58.0, from: 793, to: 1066, rank: 1 }, // North Sea (Lindisfarne 793 to Stamford Bridge 1066)
  { subject: 'longship', lon: -14.0, lat: 63.0, from: 870, to: 1100, rank: 2 }, // to Iceland
  { subject: 'longship', lon: -42.0, lat: 58.5, from: 985, to: 1100, rank: 2 }, // to Greenland
  { subject: 'longship', lon: -52.5, lat: 53.0, from: 1000, to: 1030, rank: 1 }, // Vinland, L'Anse aux Meadows
  { subject: 'longship', lon: 20.0, lat: 57.5, from: 800, to: 1100, rank: 3 }, // Baltic, the Varangian route east
  { subject: 'cog', lon: -8.0, lat: 46.0, from: 1250, to: 1499, rank: 2 }, // Bay of Biscay, the Gascon wine trade
  { subject: 'cog', lon: 5.0, lat: 39.0, from: 1300, to: 1499, rank: 3 }, // western Mediterranean
  { subject: 'dhow', lon: 64.0, lat: 15.0, from: 700, to: 1499, rank: 1 }, // Arabian Sea, the monsoon route
  { subject: 'dhow', lon: 44.0, lat: -8.0, from: 800, to: 1499, rank: 2 }, // the Swahili coast
  { subject: 'dhow', lon: 88.0, lat: 13.0, from: 800, to: 1499, rank: 2 }, // Bay of Bengal
  { subject: 'dhow', lon: 38.5, lat: 20.5, from: 700, to: 1499, rank: 3 }, // Red Sea
  { subject: 'dhow', lon: 52.0, lat: 26.5, from: 600, to: 1499, rank: 3 }, // Persian Gulf (Siraf, Hormuz)
  { subject: 'junk', lon: 114.0, lat: 13.0, from: 960, to: 1499, rank: 1 }, // South China Sea (Song sea trade)
  { subject: 'junk', lon: 125.0, lat: 29.0, from: 960, to: 1499, rank: 2 }, // East China Sea
  { subject: 'junk', lon: 108.0, lat: -5.0, from: 1100, to: 1499, rank: 3 }, // Java Sea
  { subject: 'junk_treasure', lon: 80.0, lat: 3.0, from: 1405, to: 1433, rank: 1, scale: 1.25 }, // Zheng He, Ceylon to Calicut
  { subject: 'junk_treasure', lon: 56.0, lat: 10.0, from: 1413, to: 1433, rank: 2, scale: 1.25 }, // Zheng He, to Hormuz and Malindi
  { subject: 'outrigger', lon: 178.5, lat: -18.0, from: 500, to: 1499, rank: 1 }, // Fiji
  { subject: 'outrigger', lon: -174.0, lat: -18.5, from: 950, to: 1499, rank: 2 }, // Tonga, the Tu'i Tonga sea empire
  { subject: 'outrigger', lon: -158.0, lat: 19.5, from: 1000, to: 1499, rank: 1 }, // Hawai'i
  { subject: 'outrigger', lon: 176.5, lat: -36.0, from: 1280, to: 1499, rank: 1 }, // Aotearoa (New Zealand)
  { subject: 'outrigger', lon: -150.0, lat: -16.5, from: 1000, to: 1499, rank: 2 }, // Society Islands
  { subject: 'outrigger', lon: 142.4, lat: -10.2, from: 500, to: 1499, rank: 2 }, // Torres Strait
  { subject: 'outrigger', lon: 167.5, lat: -16.0, from: 500, to: 1499, rank: 2 }, // Vanuatu
  { subject: 'outrigger', lon: 47.0, lat: -25.5, from: 500, to: 1000, rank: 3 }, // Austronesians to Madagascar
  // Medieval Europe
  { subject: 'walled_city', lon: 28.97, lat: 41.01, from: 500, to: 1499, rank: 1 }, // Constantinople
  { subject: 'walled_city', lon: 12.48, lat: 41.9, from: 500, to: 1499, rank: 1 }, // Rome
  { subject: 'walled_city', lon: 2.35, lat: 48.86, from: 500, to: 1259, rank: 2 }, // Paris (Notre-Dame from 1260)
  { subject: 'walled_city', lon: -4.02, lat: 39.86, from: 500, to: 1499, rank: 3 }, // Toledo
  { subject: 'walled_city', lon: 19.94, lat: 50.06, from: 1038, to: 1499, rank: 3 }, // Krakow
  { subject: 'walled_city', lon: 18.29, lat: 57.64, from: 1288, to: 1499, rank: 3 }, // Visby, Hanseatic walls
  { subject: 'castle', lon: -3.59, lat: 37.18, from: 1238, to: 1492, rank: 2 }, // Alhambra, Granada
  { subject: 'castle', lon: 2.36, lat: 43.21, from: 1130, to: 1499, rank: 3 }, // Carcassonne
  { subject: 'castle', lon: 19.03, lat: 54.04, from: 1274, to: 1499, rank: 2 }, // Marienburg (Malbork), Teutonic Order
  { subject: 'castle', lon: 31.27, lat: 58.52, from: 1044, to: 1499, rank: 2 }, // Novgorod Detinets
  { subject: 'cathedral', lon: -8.54, lat: 42.88, from: 1211, to: 1499, rank: 2 }, // Santiago de Compostela
  { subject: 'cathedral', lon: 1.08, lat: 51.28, from: 1070, to: 1499, rank: 3 }, // Canterbury
  { subject: 'cathedral', lon: 6.96, lat: 50.94, from: 1322, to: 1499, rank: 3 }, // Cologne (the choir)
  { subject: 'cathedral', lon: 1.49, lat: 48.45, from: 1220, to: 1499, rank: 3 }, // Chartres
  { subject: 'cathedral', lon: 10.4, lat: 63.43, from: 1070, to: 1499, rank: 2 }, // Nidaros, Trondheim
  { subject: 'church', lon: -6.41, lat: 56.33, from: 563, to: 1499, rank: 2 }, // Iona Abbey
  { subject: 'church', lon: -7.99, lat: 53.33, from: 545, to: 1499, rank: 3 }, // Clonmacnoise
  { subject: 'church', lon: 13.81, lat: 41.49, from: 529, to: 576, rank: 3 }, // Monte Cassino (sacked by the Lombards about 577)
  { subject: 'church', lon: 13.81, lat: 41.49, from: 718, to: 1499, rank: 3 }, // Monte Cassino, refounded 718
  { subject: 'church', lon: 4.66, lat: 46.43, from: 910, to: 1499, rank: 2 }, // Cluny Abbey
  { subject: 'church', lon: 6.08, lat: 50.78, from: 796, to: 1499, rank: 3 }, // Palatine Chapel, Aachen
  { subject: 'church', lon: 24.33, lat: 40.16, from: 963, to: 1499, rank: 3 }, // Mount Athos (Great Lavra)
  { subject: 'church', lon: 30.51, lat: 50.45, from: 1037, to: 1240, rank: 2 }, // St Sophia, Kyiv
  { subject: 'church', lon: 43.57, lat: 40.51, from: 1001, to: 1236, rank: 3 }, // Cathedral of Ani, Armenia
  { subject: 'church', lon: -45.5, lat: 61.1, from: 1000, to: 1450, rank: 2 }, // Norse Greenland (Brattahlid, Hvalsey)
  // Medieval Middle East and the steppe
  { subject: 'jerusalem', lon: 35.23, lat: 31.78, from: 500, to: 1499, rank: 1, scale: 1.1 }, // Jerusalem, the centre of the mappae mundi
  { subject: 'walled_city', lon: 44.58, lat: 33.09, from: 500, to: 637, rank: 1 }, // Ctesiphon, Sasanian capital
  { subject: 'domed_city', lon: 44.37, lat: 33.31, from: 762, to: 1258, rank: 1 }, // Baghdad, the Round City
  { subject: 'domed_city', lon: 36.3, lat: 33.51, from: 715, to: 1499, rank: 3 }, // Damascus, Umayyad Mosque
  { subject: 'domed_city', lon: 31.24, lat: 30.04, from: 969, to: 1499, rank: 1 }, // Cairo
  { subject: 'domed_city', lon: 51.68, lat: 32.66, from: 1000, to: 1499, rank: 3 }, // Isfahan
  { subject: 'domed_city', lon: 32.49, lat: 37.87, from: 1097, to: 1307, rank: 3 }, // Konya, Seljuks of Rum
  { subject: 'domed_city', lon: 66.98, lat: 39.65, from: 750, to: 1499, rank: 2 }, // Samarkand
  { subject: 'church', lon: 33.98, lat: 28.56, from: 565, to: 1499, rank: 2 }, // St Catherine's Monastery, Sinai
  { subject: 'camel', lon: 45.0, lat: 22.0, from: 500, to: 1499, rank: 2 }, // Arabia, incense and pilgrim caravans
  { subject: 'camel', lon: 78.0, lat: 40.5, from: 500, to: 1499, rank: 1 }, // Silk Road, Tarim Basin
  { subject: 'camel', lon: 96.0, lat: 40.2, from: 500, to: 1499, rank: 2 }, // Silk Road, Dunhuang
  { subject: 'camel', lon: 60.5, lat: 38.0, from: 500, to: 1499, rank: 3 }, // Silk Road, Merv
  { subject: 'mongol_rider', lon: 103.0, lat: 46.5, from: 1206, to: 1368, rank: 1 }, // Mongolia, Karakorum
  { subject: 'mongol_rider', lon: 55.0, lat: 48.0, from: 1237, to: 1368, rank: 2 }, // Golden Horde
  { subject: 'mongol_rider', lon: 85.0, lat: 44.5, from: 1219, to: 1368, rank: 2 }, // Chagatai Khanate
  { subject: 'mongol_rider', lon: 49.0, lat: 36.5, from: 1256, to: 1335, rank: 3 }, // Ilkhanate
  // Medieval South Asia
  { subject: 'domed_city', lon: 77.21, lat: 28.61, from: 1206, to: 1499, rank: 1 }, // Delhi Sultanate, Qutb Minar
  { subject: 'hindu_temple', lon: 79.13, lat: 10.78, from: 1010, to: 1499, rank: 1 }, // Brihadisvara, Thanjavur
  { subject: 'hindu_temple', lon: 79.92, lat: 24.85, from: 950, to: 1499, rank: 2 }, // Khajuraho
  { subject: 'hindu_temple', lon: 86.09, lat: 19.89, from: 1250, to: 1499, rank: 2 }, // Konark
  { subject: 'hindu_temple', lon: 75.18, lat: 20.02, from: 760, to: 1499, rank: 3 }, // Kailasa, Ellora
  { subject: 'elephant', lon: 80.5, lat: 22.0, from: 500, to: 1499, rank: 1 }, // India
  { subject: 'elephant', lon: 80.7, lat: 7.8, from: 500, to: 1499, rank: 3 }, // Sri Lanka
  // Medieval East and Southeast Asia
  { subject: 'chinese_city', lon: 112.45, lat: 34.62, from: 500, to: 534, rank: 1 }, // Luoyang
  { subject: 'chinese_city', lon: 108.94, lat: 34.26, from: 582, to: 904, rank: 1 }, // Chang'an
  { subject: 'pagoda', lon: 108.96, lat: 34.22, from: 905, to: 1499, rank: 3 }, // Giant Wild Goose Pagoda, Xi'an
  { subject: 'chinese_city', lon: 114.31, lat: 34.8, from: 960, to: 1127, rank: 1 }, // Kaifeng, Song capital
  { subject: 'pagoda', lon: 114.36, lat: 34.8, from: 1128, to: 1499, rank: 2 }, // Iron Pagoda, Kaifeng (built 1049; shown once the Song capital is gone)
  { subject: 'chinese_city', lon: 120.16, lat: 30.27, from: 1132, to: 1499, rank: 1 }, // Hangzhou (Lin'an, Quinsai)
  { subject: 'chinese_city', lon: 116.4, lat: 39.9, from: 1267, to: 1499, rank: 1 }, // Khanbaliq (Dadu), Beijing
  { subject: 'chinese_city', lon: 118.78, lat: 32.06, from: 1368, to: 1430, rank: 3 }, // Nanjing, early Ming capital
  { subject: 'pagoda', lon: 135.73, lat: 34.61, from: 607, to: 1499, rank: 1 }, // Horyu-ji, Nara
  { subject: 'pagoda', lon: 129.33, lat: 35.79, from: 645, to: 1499, rank: 2 }, // Gyeongju (Hwangnyongsa, Bulguksa)
  { subject: 'hindu_temple', lon: 103.87, lat: 13.41, from: 802, to: 1431, rank: 1 }, // Angkor
  { subject: 'hindu_temple', lon: 110.49, lat: -7.75, from: 850, to: 1499, rank: 2 }, // Prambanan, Java
  { subject: 'hindu_temple', lon: 108.12, lat: 15.76, from: 500, to: 1499, rank: 3 }, // My Son, Champa
  { subject: 'elephant', lon: 100.0, lat: 17.5, from: 1238, to: 1499, rank: 3 }, // Sukhothai and Ayutthaya
  // Medieval Africa
  { subject: 'enthroned_king', lon: -7.98, lat: 15.77, from: 700, to: 1076, rank: 1 }, // king of Ghana, Koumbi Saleh
  { subject: 'enthroned_king', lon: -6.5, lat: 13.0, from: 1235, to: 1499, rank: 1 }, // king of Mali (Mansa Musa in the Catalan Atlas)
  { subject: 'domed_city', lon: -3.0, lat: 16.77, from: 1100, to: 1499, rank: 2 }, // Timbuktu
  { subject: 'walled_city', lon: 5.62, lat: 6.34, from: 1180, to: 1499, rank: 2 }, // Benin City walls
  { subject: 'walled_city', lon: 14.5, lat: 13.8, from: 700, to: 1380, rank: 3 }, // Njimi, Kanem
  { subject: 'walled_city', lon: 14.24, lat: -6.27, from: 1390, to: 1499, rank: 3 }, // Mbanza Kongo
  { subject: 'domed_city', lon: 39.51, lat: -8.96, from: 1000, to: 1499, rank: 1 }, // Kilwa, Great Mosque
  { subject: 'domed_city', lon: 45.34, lat: 2.04, from: 1269, to: 1499, rank: 3 }, // Mogadishu
  { subject: 'domed_city', lon: -7.99, lat: 31.63, from: 1070, to: 1499, rank: 2 }, // Marrakesh, Koutoubia
  { subject: 'domed_city', lon: -4.98, lat: 34.06, from: 859, to: 1499, rank: 3 }, // Fez, al-Qarawiyyin
  { subject: 'domed_city', lon: 10.1, lat: 35.68, from: 670, to: 1499, rank: 2 }, // Kairouan, Great Mosque
  { subject: 'domed_city', lon: -4.78, lat: 37.88, from: 784, to: 1236, rank: 1 }, // Cordoba, the Mezquita
  { subject: 'stone_enclosure', lon: 30.93, lat: -20.27, from: 1100, to: 1450, rank: 1 }, // Great Zimbabwe
  { subject: 'stone_enclosure', lon: 29.39, lat: -22.2, from: 1075, to: 1220, rank: 3 }, // Mapungubwe
  { subject: 'prester_john', lon: 39.04, lat: 12.03, from: 1306, to: 1499, rank: 1 }, // Lalibela, the land of Prester John
  { subject: 'church', lon: 38.72, lat: 14.13, from: 500, to: 940, rank: 1 }, // Aksum, St Mary of Zion
  { subject: 'church', lon: 30.47, lat: 18.22, from: 569, to: 1400, rank: 2 }, // Old Dongola, Makuria
  { subject: 'camel', lon: -2.0, lat: 22.0, from: 500, to: 1499, rank: 1 }, // Saharan gold and salt caravans
  { subject: 'camel', lon: 14.0, lat: 25.0, from: 700, to: 1499, rank: 2 }, // Fezzan to Kanem
  { subject: 'elephant', lon: 24.0, lat: 2.0, from: 500, to: 1499, rank: 2 }, // Central Africa
  // The medieval Americas and Oceania
  { subject: 'mound_city', lon: -90.06, lat: 38.66, from: 1050, to: 1350, rank: 1 }, // Cahokia
  { subject: 'mound_city', lon: -87.63, lat: 33.0, from: 1100, to: 1450, rank: 3 }, // Moundville
  { subject: 'step_pyramid', lon: -99.13, lat: 19.43, from: 1325, to: 1499, rank: 1 }, // Tenochtitlan, Templo Mayor
  { subject: 'step_pyramid', lon: -98.84, lat: 19.69, from: 500, to: 550, rank: 1 }, // Teotihuacan
  { subject: 'step_pyramid', lon: -99.34, lat: 20.06, from: 950, to: 1150, rank: 2 }, // Tula, Toltecs
  { subject: 'step_pyramid', lon: -96.77, lat: 17.04, from: 500, to: 750, rank: 3 }, // Monte Alban
  { subject: 'step_pyramid', lon: -88.57, lat: 20.68, from: 600, to: 1200, rank: 1 }, // Chichen Itza
  { subject: 'step_pyramid', lon: -89.46, lat: 20.63, from: 1220, to: 1450, rank: 2 }, // Mayapan
  { subject: 'step_pyramid', lon: -89.62, lat: 17.22, from: 500, to: 900, rank: 2 }, // Tikal
  { subject: 'step_pyramid', lon: -92.05, lat: 17.48, from: 500, to: 800, rank: 3 }, // Palenque
  { subject: 'andean_city', lon: -71.97, lat: -13.53, from: 1200, to: 1499, rank: 1 }, // Cusco, Coricancha
  { subject: 'andean_city', lon: -68.67, lat: -16.55, from: 500, to: 1100, rank: 1 }, // Tiwanaku
  { subject: 'andean_city', lon: -79.07, lat: -8.1, from: 900, to: 1470, rank: 1 }, // Chan Chan, Chimu
  { subject: 'andean_city', lon: -74.2, lat: -13.06, from: 600, to: 1000, rank: 2 }, // Wari
  { subject: 'andean_city', lon: -78.99, lat: -8.15, from: 500, to: 750, rank: 2 }, // Moche, Huacas del Sol y de la Luna
  { subject: 'andean_city', lon: -72.54, lat: -13.16, from: 1450, to: 1499, rank: 3 }, // Machu Picchu
  { subject: 'moai', lon: -109.35, lat: -27.12, from: 1250, to: 1499, rank: 1 }, // Rapa Nui
  // Antiquity (the Ptolemaic era, to 499; astronomical years: 500 BCE = -499)
  // Sea set pieces: wind heads round the world, as on the Renaissance Ptolemy maps
  { subject: 'wind_head', lon: -35.0, lat: 42.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // North Atlantic
  { subject: 'wind_head', lon: 2.0, lat: 67.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // Norwegian Sea
  { subject: 'wind_head', lon: -55.0, lat: 28.0, from: -2999, to: 499, rank: 2, scale: 1.1 }, // Sargasso Sea
  { subject: 'wind_head', lon: -15.0, lat: -30.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // South Atlantic
  { subject: 'wind_head', lon: 75.0, lat: -22.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // Indian Ocean
  { subject: 'wind_head', lon: 63.0, lat: 12.0, from: -2999, to: 499, rank: 2, scale: 1.1 }, // Erythraean Sea (Arabian Sea)
  { subject: 'wind_head', lon: -145.0, lat: 28.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // North Pacific
  { subject: 'wind_head', lon: -110.0, lat: -35.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // South Pacific
  { subject: 'wind_head', lon: -80.0, lat: -42.0, from: -2999, to: 499, rank: 2, scale: 1.1 }, // off Chile
  { subject: 'wind_head', lon: 155.0, lat: 25.0, from: -2999, to: 499, rank: 2, scale: 1.1 }, // West Pacific
  { subject: 'wind_head', lon: 125.0, lat: -42.0, from: -2999, to: 499, rank: 1, scale: 1.1 }, // south of Australia
  { subject: 'wind_head', lon: 160.0, lat: -38.0, from: -2999, to: 499, rank: 2, scale: 1.1 }, // Tasman Sea
  // Ptolemy's mountains
  { subject: 'mountains', lon: 9.5, lat: 46.5, from: -2999, to: 499, rank: 2 }, // Alpes
  { subject: 'mountains', lon: -5.0, lat: 32.0, from: -2999, to: 499, rank: 2 }, // Atlas
  { subject: 'mountains', lon: 44.0, lat: 42.6, from: -2999, to: 499, rank: 3 }, // Caucasus
  { subject: 'mountains', lon: 85.0, lat: 29.5, from: -2999, to: 499, rank: 1 }, // Imaus (Himalaya)
  { subject: 'mountains', lon: 80.0, lat: 42.0, from: -2999, to: 499, rank: 2 }, // Tian Shan
  { subject: 'mountains', lon: 70.0, lat: 35.5, from: -2999, to: 499, rank: 3 }, // Paropamisus (Hindu Kush)
  { subject: 'mountains', lon: 29.9, lat: 0.4, from: -2999, to: 499, rank: 2 }, // Lunae Montes (Rwenzori)
  { subject: 'mountains', lon: 38.6, lat: 11.0, from: -2999, to: 499, rank: 3 }, // Ethiopian Highlands
  { subject: 'mountains', lon: -69.0, lat: -25.0, from: -2999, to: 499, rank: 1 }, // Andes
  { subject: 'mountains', lon: -110.0, lat: 42.0, from: -2999, to: 499, rank: 1 }, // Rocky Mountains
  { subject: 'mountains', lon: 148.0, lat: -30.0, from: -2999, to: 499, rank: 2 }, // Great Dividing Range
  // Rock art (painted and carved through the whole era)
  { subject: 'rock_art', lon: 132.9, lat: -12.4, from: -2999, to: 499, rank: 1 }, // Ubirr, Kakadu
  { subject: 'rock_art', lon: 116.8, lat: -20.6, from: -2999, to: 499, rank: 1 }, // Murujuga
  { subject: 'rock_art', lon: 131.04, lat: -25.34, from: -2999, to: 499, rank: 1 }, // Uluru
  { subject: 'rock_art', lon: 126.0, lat: -16.0, from: -2999, to: 499, rank: 3 }, // Kimberley
  { subject: 'rock_art', lon: 142.5, lat: -37.2, from: -2999, to: 499, rank: 3 }, // Gariwerd (Grampians)
  { subject: 'rock_art', lon: 8.0, lat: 25.5, from: -2999, to: 499, rank: 1 }, // Tassili n'Ajjer
  { subject: 'rock_art', lon: 14.4, lat: -20.6, from: -2999, to: 499, rank: 2 }, // Twyfelfontein
  { subject: 'rock_art', lon: 29.3, lat: -29.2, from: -2999, to: 499, rank: 2 }, // Drakensberg (San)
  { subject: 'rock_art', lon: 21.7, lat: -18.75, from: -2999, to: 499, rank: 3 }, // Tsodilo Hills
  { subject: 'rock_art', lon: 77.6, lat: 23.15, from: -2999, to: 499, rank: 2 }, // Bhimbetka
  { subject: 'rock_art', lon: 49.4, lat: 40.1, from: -2999, to: 499, rank: 3 }, // Gobustan
  { subject: 'rock_art', lon: 11.3, lat: 58.7, from: -1699, to: -499, rank: 2 }, // Tanum (Bronze Age)
  { subject: 'rock_art', lon: 10.3, lat: 46.0, from: -2999, to: 0, rank: 2 }, // Valcamonica
  { subject: 'rock_art', lon: -70.67, lat: -47.15, from: -2999, to: 499, rank: 1 }, // Cueva de las Manos
  { subject: 'rock_art', lon: -70.6, lat: -17.3, from: -2999, to: 499, rank: 2 }, // Toquepala
  { subject: 'rock_art', lon: -42.6, lat: -8.8, from: -2999, to: 499, rank: 2 }, // Serra da Capivara
  { subject: 'rock_art', lon: -110.2, lat: 38.5, from: -2999, to: 499, rank: 2 }, // Horseshoe Canyon (Barrier Canyon style)
  { subject: 'rock_art', lon: -101.5, lat: 29.8, from: -2999, to: 499, rank: 2 }, // Lower Pecos
  // Ships
  { subject: 'nile_boat', lon: 31.5, lat: 25.5, from: -2999, to: 499, rank: 2 }, // the Nile
  { subject: 'nile_boat', lon: 33.0, lat: 33.4, from: -2599, to: -1550, rank: 2 }, // to Byblos for cedar
  { subject: 'nile_boat', lon: 38.0, lat: 19.5, from: -1469, to: -1457, rank: 2 }, // Hatshepsut's voyage to Punt
  { subject: 'phoenician_ship', lon: 34.2, lat: 34.2, from: -1199, to: -331, rank: 1 }, // Tyre and Sidon
  { subject: 'phoenician_ship', lon: 10.8, lat: 37.6, from: -800, to: -145, rank: 1 }, // Carthage
  { subject: 'phoenician_ship', lon: 3.0, lat: 37.6, from: -1100, to: -145, rank: 2 }, // western Mediterranean
  { subject: 'phoenician_ship', lon: -8.0, lat: 35.5, from: -1100, to: -145, rank: 3 }, // to Gadir
  { subject: 'phoenician_ship', lon: -17.5, lat: 15.0, from: -499, to: -450, rank: 2 }, // Hanno's voyage
  { subject: 'phoenician_ship', lon: 42.0, lat: -12.0, from: -599, to: -597, rank: 3 }, // round Africa for Necho II
  { subject: 'trireme', lon: 34.0, lat: 43.0, from: -600, to: 400, rank: 2 }, // Pontus Euxinus (Black Sea)
  { subject: 'trireme', lon: 29.0, lat: 32.6, from: -300, to: -30, rank: 2 }, // Ptolemaic fleet, Alexandria
  { subject: 'trireme', lon: 10.5, lat: 39.5, from: -260, to: 400, rank: 3 }, // Tyrrhenian Sea, Roman fleet
  { subject: 'outrigger', lon: 145.0, lat: 14.5, from: -1500, to: 499, rank: 2 }, // Marianas
  { subject: 'outrigger', lon: 151.0, lat: -4.0, from: -1350, to: 499, rank: 1 }, // Bismarck Archipelago (Lapita)
  { subject: 'outrigger', lon: 165.5, lat: -21.5, from: -1100, to: 499, rank: 2 }, // New Caledonia (Lapita)
  { subject: 'outrigger', lon: 167.5, lat: -16.0, from: -1000, to: 499, rank: 1 }, // Vanuatu
  { subject: 'outrigger', lon: 178.0, lat: -18.0, from: -900, to: 499, rank: 1 }, // Fiji
  { subject: 'outrigger', lon: -175.2, lat: -21.2, from: -850, to: 499, rank: 2 }, // Tonga
  { subject: 'outrigger', lon: -172.0, lat: -13.8, from: -800, to: 499, rank: 2 }, // Samoa
  { subject: 'outrigger', lon: 110.0, lat: -5.0, from: -500, to: 499, rank: 3 }, // Java Sea
  // Europe
  { subject: 'stone_circle', lon: -1.83, lat: 51.18, from: -2500, to: 499, rank: 1 }, // Stonehenge
  { subject: 'stone_circle', lon: -3.23, lat: 59.0, from: -2500, to: 499, rank: 2 }, // Ring of Brodgar
  { subject: 'stone_circle', lon: -6.75, lat: 58.2, from: -2900, to: 499, rank: 2 }, // Callanish
  { subject: 'walled_city', lon: 26.24, lat: 39.96, from: -2999, to: -1180, rank: 1 }, // Troy
  { subject: 'walled_city', lon: 25.16, lat: 35.3, from: -1899, to: -1350, rank: 1 }, // Knossos
  { subject: 'walled_city', lon: 22.76, lat: 37.73, from: -1599, to: -1100, rank: 1 }, // Mycenae
  { subject: 'walled_city', lon: 12.49, lat: 41.89, from: -752, to: 79, rank: 1 }, // Rome
  { subject: 'amphitheatre', lon: 12.49, lat: 41.89, from: 80, to: 499, rank: 1 }, // Colosseum, Rome
  { subject: 'walled_city', lon: 15.29, lat: 37.07, from: -733, to: 499, rank: 3 }, // Syracuse
  { subject: 'walled_city', lon: 5.37, lat: 43.3, from: -599, to: 499, rank: 3 }, // Massalia
  { subject: 'walled_city', lon: 28.97, lat: 41.01, from: -656, to: 329, rank: 3 }, // Byzantion
  { subject: 'walled_city', lon: 28.97, lat: 41.01, from: 330, to: 499, rank: 1 }, // Constantinople
  { subject: 'temple', lon: 27.36, lat: 37.95, from: -549, to: 262, rank: 3 }, // Temple of Artemis, Ephesus
  { subject: 'temple', lon: 21.63, lat: 37.64, from: -455, to: 426, rank: 3 }, // Temple of Zeus, Olympia
  { subject: 'temple', lon: 15.0, lat: 40.42, from: -549, to: 499, rank: 3 }, // Paestum
  { subject: 'amphitheatre', lon: 4.36, lat: 43.83, from: 70, to: 499, rank: 3 }, // Nemausus (Nimes)
  { subject: 'milestone', lon: 14.5, lat: 41.3, from: -311, to: 499, rank: 2 }, // Via Appia
  { subject: 'milestone', lon: 4.5, lat: 46.0, from: -19, to: 499, rank: 2 }, // Via Agrippa, Gaul
  { subject: 'milestone', lon: -1.5, lat: 52.6, from: 47, to: 410, rank: 2 }, // Watling Street, Britannia
  { subject: 'milestone', lon: -1.0, lat: 39.0, from: -7, to: 499, rank: 3 }, // Via Augusta, Hispania
  { subject: 'milestone', lon: 22.5, lat: 40.9, from: -145, to: 499, rank: 3 }, // Via Egnatia
  { subject: 'milestone', lon: 32.0, lat: 39.0, from: -129, to: 499, rank: 3 }, // roads of Asia Minor
  { subject: 'milestone', lon: 9.5, lat: 35.5, from: 14, to: 439, rank: 3 }, // roads of Africa Proconsularis
  { subject: 'elephant', lon: 7.0, lat: 45.2, from: -217, to: -216, rank: 1 }, // Hannibal crosses the Alps
  // Africa
  { subject: 'walled_city', lon: 10.32, lat: 36.85, from: -813, to: -145, rank: 1 }, // Carthage
  { subject: 'walled_city', lon: 10.32, lat: 36.85, from: -43, to: 499, rank: 1 }, // Roman Carthage
  { subject: 'amphitheatre', lon: 10.71, lat: 35.3, from: 238, to: 499, rank: 2 }, // Thysdrus (El Djem)
  { subject: 'elephant', lon: 9.0, lat: 34.6, from: -300, to: -145, rank: 2 }, // Carthaginian war elephants
  { subject: 'walled_city', lon: 29.92, lat: 31.2, from: -330, to: 499, rank: 1 }, // Alexandria
  { subject: 'walled_city', lon: 32.65, lat: 25.7, from: -1999, to: -1000, rank: 3 }, // Thebes
  { subject: 'walled_city', lon: 30.4, lat: 19.6, from: -2399, to: -1500, rank: 2 }, // Kerma
  { subject: 'nubian_pyramids', lon: 31.9, lat: 18.5, from: -750, to: -300, rank: 1 }, // El-Kurru and Nuri (Napata)
  { subject: 'stele', lon: 38.72, lat: 14.13, from: 300, to: 499, rank: 1, scale: 0.85 }, // Aksum
  { subject: 'nubian_pyramids', lon: 33.75, lat: 16.94, from: -299, to: 350, rank: 1, scale: 0.85 }, // Meroe
  { subject: 'nok_head', lon: 8.0, lat: 9.6, from: -899, to: 499, rank: 1 }, // Nok
  { subject: 'walled_city', lon: 13.15, lat: 26.55, from: -499, to: 499, rank: 2 }, // Garama (Garamantes)
  { subject: 'camel', lon: 2.0, lat: 22.0, from: 200, to: 499, rank: 1 }, // Sahara
  { subject: 'camel', lon: 45.0, lat: 8.0, from: -1000, to: 499, rank: 3 }, // Horn of Africa
  // Western Asia
  { subject: 'ziggurat', lon: 45.64, lat: 31.32, from: -2999, to: -2100, rank: 1 }, // Uruk
  { subject: 'ziggurat', lon: 46.1, lat: 30.96, from: -2099, to: -499, rank: 1 }, // Ur
  { subject: 'ziggurat', lon: 48.52, lat: 32.01, from: -1249, to: -639, rank: 2 }, // Chogha Zanbil
  { subject: 'ziggurat', lon: 43.26, lat: 35.46, from: -1800, to: -614, rank: 3 }, // Assur
  { subject: 'walled_city', lon: 44.42, lat: 32.54, from: -1893, to: -605, rank: 1 }, // Babylon
  { subject: 'ziggurat', lon: 44.42, lat: 32.54, from: -604, to: -274, rank: 1 }, // Etemenanki, Babylon
  { subject: 'walled_city', lon: 43.15, lat: 36.36, from: -900, to: -611, rank: 1 }, // Nineveh
  { subject: 'walled_city', lon: 34.62, lat: 40.02, from: -1649, to: -1180, rank: 1 }, // Hattusa
  { subject: 'walled_city', lon: 40.89, lat: 34.55, from: -2899, to: -1759, rank: 2 }, // Mari
  { subject: 'walled_city', lon: 36.8, lat: 35.8, from: -2999, to: -1600, rank: 3 }, // Ebla
  { subject: 'walled_city', lon: 35.78, lat: 35.6, from: -1449, to: -1185, rank: 3 }, // Ugarit
  { subject: 'walled_city', lon: 35.44, lat: 31.87, from: -2999, to: -1550, rank: 3 }, // Jericho
  { subject: 'walled_city', lon: 35.23, lat: 31.78, from: -999, to: 499, rank: 2 }, // Jerusalem
  { subject: 'walled_city', lon: 36.16, lat: 36.2, from: -299, to: 499, rank: 2 }, // Antioch
  { subject: 'walled_city', lon: 50.52, lat: 26.23, from: -2199, to: -1600, rank: 3 }, // Dilmun
  { subject: 'walled_city', lon: 45.33, lat: 15.42, from: -799, to: 499, rank: 2 }, // Marib (Saba)
  { subject: 'walled_city', lon: 44.58, lat: 33.09, from: 226, to: 499, rank: 2 }, // Ctesiphon
  { subject: 'temple', lon: 36.2, lat: 34.0, from: 60, to: 499, rank: 2 }, // Baalbek
  { subject: 'temple', lon: 38.27, lat: 34.55, from: 32, to: 499, rank: 3 }, // Temple of Bel, Palmyra
  { subject: 'rock_tomb', lon: 35.44, lat: 30.32, from: -99, to: 499, rank: 1 }, // Petra
  { subject: 'rock_tomb', lon: 37.95, lat: 26.79, from: 0, to: 499, rank: 3 }, // Hegra
  { subject: 'apadana', lon: 52.89, lat: 29.93, from: -517, to: -329, rank: 1 }, // Persepolis
  { subject: 'apadana', lon: 48.25, lat: 32.19, from: -519, to: -329, rank: 2 }, // Susa
  { subject: 'camel', lon: 45.0, lat: 22.0, from: -1000, to: 499, rank: 1 }, // Arabia
  { subject: 'camel', lon: 37.5, lat: 27.0, from: -300, to: 106, rank: 3 }, // Nabataean incense road
  { subject: 'camel', lon: 57.0, lat: 32.0, from: -900, to: 499, rank: 3 }, // Persia
  { subject: 'camel', lon: 75.0, lat: 39.5, from: -129, to: 499, rank: 2 }, // Silk Road, Tarim Basin
  { subject: 'elephant', lon: 38.0, lat: 35.5, from: -305, to: -187, rank: 3 }, // Seleucid war elephants (Apamea)
  // Central and South Asia
  { subject: 'walled_city', lon: 62.17, lat: 38.21, from: -2299, to: -1700, rank: 2 }, // Gonur Tepe
  { subject: 'walled_city', lon: 61.33, lat: 30.6, from: -2999, to: -1800, rank: 3 }, // Shahr-i Sokhta
  { subject: 'walled_city', lon: 59.57, lat: 52.65, from: -1999, to: -1700, rank: 2 }, // Arkaim
  { subject: 'walled_city', lon: 66.9, lat: 36.76, from: -499, to: 499, rank: 2 }, // Bactra
  { subject: 'walled_city', lon: 66.98, lat: 39.67, from: -499, to: 499, rank: 3 }, // Maracanda (Samarkand)
  { subject: 'walled_city', lon: 68.14, lat: 27.33, from: -2499, to: -1900, rank: 1 }, // Mohenjo-daro
  { subject: 'walled_city', lon: 72.86, lat: 30.63, from: -2599, to: -1900, rank: 2 }, // Harappa
  { subject: 'walled_city', lon: 85.14, lat: 25.6, from: -489, to: 499, rank: 1 }, // Pataliputra
  { subject: 'stupa', lon: 77.74, lat: 23.48, from: -99, to: 499, rank: 1 }, // Sanchi (the motif draws the toranas of the 1st century BCE)
  { subject: 'stupa', lon: 80.82, lat: 24.45, from: -149, to: 499, rank: 3 }, // Bharhut
  { subject: 'stupa', lon: 80.36, lat: 16.57, from: -199, to: 499, rank: 2 }, // Amaravati
  { subject: 'stupa', lon: 80.39, lat: 8.35, from: -139, to: 499, rank: 1 }, // Ruwanwelisaya, Anuradhapura
  { subject: 'stupa', lon: 72.83, lat: 33.75, from: -249, to: 499, rank: 2 }, // Dharmarajika, Taxila
  { subject: 'elephant', lon: 80.0, lat: 21.0, from: -999, to: 499, rank: 1 }, // India, war elephants
  { subject: 'elephant', lon: 80.7, lat: 7.6, from: -500, to: 499, rank: 3 }, // Taprobane (Sri Lanka)
  { subject: 'elephant', lon: 100.0, lat: 15.0, from: -500, to: 499, rank: 3 }, // mainland Southeast Asia
  { subject: 'walled_city', lon: 105.1, lat: 10.2, from: 100, to: 499, rank: 3 }, // Oc Eo (Funan)
  // East Asia
  { subject: 'chinese_city', lon: 119.99, lat: 30.4, from: -2999, to: -2300, rank: 1 }, // Liangzhu
  { subject: 'chinese_city', lon: 111.5, lat: 35.88, from: -2299, to: -1900, rank: 2 }, // Taosi
  { subject: 'chinese_city', lon: 112.69, lat: 34.7, from: -1899, to: -1500, rank: 1 }, // Erlitou
  { subject: 'chinese_city', lon: 114.3, lat: 36.12, from: -1299, to: -1045, rank: 1 }, // Yin (Anyang), Shang
  { subject: 'chinese_city', lon: 108.75, lat: 34.22, from: -1045, to: -770, rank: 1 }, // Haojing, Western Zhou
  { subject: 'chinese_city', lon: 112.45, lat: 34.68, from: -769, to: -255, rank: 1 }, // Luoyi, Eastern Zhou
  { subject: 'chinese_city', lon: 118.3, lat: 36.85, from: -850, to: -220, rank: 3 }, // Linzi (Qi)
  { subject: 'terracotta_warrior', lon: 109.27, lat: 34.38, from: -209, to: 499, rank: 1 }, // Terracotta Army, Lintong
  { subject: 'chinese_city', lon: 108.88, lat: 34.31, from: -201, to: 499, rank: 2 }, // Chang'an
  { subject: 'chinese_city', lon: 112.45, lat: 34.68, from: 25, to: 499, rank: 1 }, // Luoyang, Eastern Han
  { subject: 'chinese_city', lon: 118.78, lat: 32.06, from: 229, to: 499, rank: 2 }, // Jiankang
  { subject: 'chinese_city', lon: 125.75, lat: 39.0, from: -107, to: 313, rank: 3 }, // Lelang
  { subject: 'chinese_city', lon: 129.21, lat: 35.84, from: -56, to: 499, rank: 3 }, // Gyeongju (Silla)
  { subject: 'great_wall', lon: 108.5, lat: 39.6, from: -220, to: 499, rank: 1 }, // Qin wall, Ordos
  { subject: 'great_wall', lon: 114.5, lat: 40.8, from: -220, to: 499, rank: 2 }, // Qin wall, north of Dai
  { subject: 'great_wall', lon: 121.0, lat: 41.9, from: -220, to: 499, rank: 3 }, // Qin wall, Liaodong
  { subject: 'great_wall', lon: 94.5, lat: 40.3, from: -110, to: 499, rank: 2 }, // Han wall, Dunhuang
  // The Americas
  { subject: 'mound_city', lon: -91.9, lat: 32.37, from: -2999, to: -2799, rank: 2 }, // Watson Brake
  { subject: 'mound_city', lon: -91.41, lat: 32.64, from: -1699, to: -1099, rank: 1 }, // Poverty Point
  { subject: 'mound_city', lon: -80.74, lat: 39.92, from: -249, to: -149, rank: 2 }, // Grave Creek (Adena)
  { subject: 'mound_city', lon: -83.0, lat: 39.38, from: -199, to: 499, rank: 1 }, // Mound City (Hopewell)
  { subject: 'mound_city', lon: -82.43, lat: 40.05, from: 1, to: 499, rank: 3 }, // Newark Earthworks
  { subject: 'olmec_head', lon: -94.76, lat: 17.75, from: -1199, to: -899, rank: 1 }, // San Lorenzo
  { subject: 'olmec_head', lon: -94.04, lat: 18.1, from: -899, to: -399, rank: 1 }, // La Venta
  { subject: 'olmec_head', lon: -95.43, lat: 18.47, from: -899, to: -399, rank: 3 }, // Tres Zapotes
  { subject: 'step_pyramid', lon: -98.84, lat: 19.69, from: -100, to: 499, rank: 1 }, // Teotihuacan
  { subject: 'step_pyramid', lon: -99.18, lat: 19.3, from: -799, to: -49, rank: 2 }, // Cuicuilco
  { subject: 'step_pyramid', lon: -98.3, lat: 19.06, from: -299, to: 499, rank: 3 }, // Cholula
  { subject: 'step_pyramid', lon: -96.77, lat: 17.04, from: -499, to: 499, rank: 2 }, // Monte Alban
  { subject: 'step_pyramid', lon: -89.92, lat: 17.75, from: -599, to: 149, rank: 1 }, // El Mirador
  { subject: 'step_pyramid', lon: -89.62, lat: 17.22, from: 150, to: 499, rank: 1 }, // Tikal
  { subject: 'step_pyramid', lon: -90.55, lat: 14.63, from: -799, to: 499, rank: 3 }, // Kaminaljuyu
  { subject: 'step_pyramid', lon: -77.52, lat: -10.89, from: -2599, to: -1999, rank: 1 }, // Caral
  { subject: 'step_pyramid', lon: -77.18, lat: -9.59, from: -1199, to: -499, rank: 1 }, // Chavin de Huantar
  { subject: 'step_pyramid', lon: -78.98, lat: -8.15, from: 100, to: 499, rank: 1 }, // Huaca del Sol (Moche)
  { subject: 'step_pyramid', lon: -68.67, lat: -16.55, from: 300, to: 499, rank: 2 }, // Tiwanaku
  { subject: 'geoglyph', lon: -75.13, lat: -14.69, from: -499, to: 499, rank: 1 }, // Nazca lines
  { subject: 'geoglyph', lon: -76.3, lat: -13.79, from: -199, to: 499, rank: 3 }, // Paracas Candelabra
  // The 19th century (the Imperial atlas era, 1800-1899): steam, rail, telegraph, mines, mills and plantations
  // Sea: steamships, cables, whaling grounds and lighthouses
  { subject: 'steamship', lon: -73.95, lat: 41.75, from: 1807, to: 1899, rank: 3 }, // Fulton's Clermont, Hudson River
  { subject: 'steamship', lon: -90.1, lat: 29.6, from: 1812, to: 1899, rank: 2 }, // Mississippi steamboats, New Orleans
  { subject: 'steamship', lon: 0.5, lat: 50.3, from: 1821, to: 1899, rank: 3 }, // cross-Channel packets
  { subject: 'steamship', lon: 18.0, lat: 35.0, from: 1840, to: 1899, rank: 2 }, // P&O, Mediterranean
  { subject: 'steamship', lon: 88.0, lat: 14.0, from: 1842, to: 1899, rank: 2 }, // P&O, Bay of Bengal
  { subject: 'steamship', lon: 113.0, lat: 15.0, from: 1845, to: 1899, rank: 2 }, // P&O, South China Sea
  { subject: 'steamship', lon: -110.0, lat: 18.0, from: 1849, to: 1899, rank: 2 }, // Pacific Mail, Panama to San Francisco
  { subject: 'steamship', lon: -32.0, lat: -12.0, from: 1851, to: 1899, rank: 2 }, // Royal Mail, to Brazil and the Plate
  { subject: 'steamship', lon: 100.0, lat: -36.0, from: 1852, to: 1899, rank: 1 }, // to Australia
  { subject: 'steamship', lon: -2.0, lat: -22.0, from: 1857, to: 1899, rank: 1 }, // Union Line, to the Cape
  { subject: 'telegraph_cable', lon: -22.0, lat: 50.5, from: 1866, to: 1899, rank: 1 }, // Atlantic cable (Great Eastern)
  { subject: 'telegraph_cable', lon: 62.0, lat: 16.5, from: 1870, to: 1899, rank: 2 }, // Suez, Aden and Bombay cable
  { subject: 'telegraph_cable', lon: 120.0, lat: -11.5, from: 1871, to: 1899, rank: 2 }, // Java to Port Darwin
  { subject: 'telegraph_cable', lon: -27.0, lat: 6.0, from: 1874, to: 1899, rank: 2 }, // Lisbon to Pernambuco
  { subject: 'telegraph_cable', lon: 6.0, lat: -3.0, from: 1886, to: 1899, rank: 3 }, // West African cable
  { subject: 'whale', lon: -69.0, lat: 40.3, from: 1800, to: 1880, rank: 2 }, // Nantucket and New Bedford whalers
  { subject: 'whale', lon: -125.0, lat: -2.0, from: 1818, to: 1870, rank: 1 }, // the Offshore Ground, Pacific
  { subject: 'whale', lon: 150.0, lat: 35.0, from: 1820, to: 1870, rank: 2 }, // the Japan Ground
  { subject: 'whale', lon: 155.0, lat: -38.0, from: 1800, to: 1850, rank: 2 }, // sperm whaling off New South Wales
  { subject: 'whale', lon: 176.0, lat: -42.5, from: 1830, to: 1860, rank: 3 }, // New Zealand shore whaling
  { subject: 'whale', lon: -170.0, lat: 67.0, from: 1848, to: 1899, rank: 2 }, // Bering Strait and Arctic whaling
  { subject: 'lighthouse', lon: -2.39, lat: 56.43, from: 1811, to: 1899, rank: 3 }, // Bell Rock
  { subject: 'lighthouse', lon: -9.6, lat: 51.39, from: 1854, to: 1899, rank: 3 }, // Fastnet
  { subject: 'lighthouse', lon: -75.53, lat: 35.25, from: 1870, to: 1899, rank: 3 }, // Cape Hatteras
  { subject: 'lighthouse', lon: -70.21, lat: 43.62, from: 1800, to: 1899, rank: 3 }, // Portland Head
  { subject: 'lighthouse', lon: 20.0, lat: -34.83, from: 1849, to: 1899, rank: 3 }, // Cape Agulhas
  { subject: 'lighthouse', lon: 151.29, lat: -33.85, from: 1818, to: 1899, rank: 3 }, // Macquarie Lighthouse, Sydney
  // Europe
  { subject: 'factory', lon: -2.24, lat: 53.48, from: 1800, to: 1899, rank: 1 }, // Manchester, Cottonopolis
  { subject: 'factory', lon: 4.83, lat: 45.76, from: 1800, to: 1899, rank: 2 }, // Lyon silk
  { subject: 'factory', lon: 5.57, lat: 50.63, from: 1817, to: 1899, rank: 3 }, // Liege (Cockerill)
  { subject: 'factory', lon: 19.46, lat: 51.76, from: 1850, to: 1899, rank: 3 }, // Lodz textile mills
  { subject: 'mine', lon: -1.6, lat: 55.0, from: 1800, to: 1899, rank: 3 }, // Northumberland and Durham coal
  { subject: 'mine', lon: 18.9, lat: 50.3, from: 1840, to: 1899, rank: 3 }, // Upper Silesian coal
  { subject: 'railway', lon: -1.4, lat: 54.55, from: 1825, to: 1899, rank: 3 }, // Stockton and Darlington
  { subject: 'railway', lon: 11.0, lat: 49.47, from: 1835, to: 1899, rank: 3 }, // Nuremberg and Furth
  { subject: 'railway', lon: 33.5, lat: 57.5, from: 1851, to: 1899, rank: 2 }, // St Petersburg and Moscow
  { subject: 'crystal_palace', lon: -0.17, lat: 51.5, from: 1851, to: 1852, rank: 1 }, // Crystal Palace, Hyde Park (Great Exhibition)
  { subject: 'crystal_palace', lon: -0.07, lat: 51.42, from: 1854, to: 1936, rank: 1 }, // Crystal Palace, Sydenham (rebuilt 1854)
  { subject: 'canal', lon: -4.7, lat: 57.1, from: 1822, to: 1899, rank: 3 }, // Caledonian Canal
  { subject: 'canal', lon: 14.5, lat: 58.5, from: 1832, to: 1899, rank: 3 }, // Gota Canal
  { subject: 'canal', lon: 9.6, lat: 54.2, from: 1895, to: 1899, rank: 3 }, // Kiel Canal
  { subject: 'fort', lon: -5.35, lat: 36.14, from: 1800, to: 1899, rank: 2 }, // Gibraltar
  { subject: 'fort', lon: 33.52, lat: 44.6, from: 1800, to: 1899, rank: 2 }, // Sevastopol
  { subject: 'fort', lon: 29.77, lat: 59.99, from: 1800, to: 1899, rank: 3 }, // Kronstadt
  { subject: 'mountains', lon: 9.5, lat: 46.4, from: 1800, to: 1899, rank: 2, scale: 1.25 }, // Alps
  { subject: 'mountains', lon: 44.0, lat: 42.6, from: 1800, to: 1899, rank: 3, scale: 1.25 }, // Caucasus
  { subject: 'mountains', lon: 59.5, lat: 60.0, from: 1800, to: 1899, rank: 3, scale: 1.25 }, // Urals
  // Asia
  { subject: 'mountains', lon: 85.0, lat: 29.5, from: 1800, to: 1899, rank: 1, scale: 1.25 }, // Himalaya
  { subject: 'mountains', lon: 80.0, lat: 42.0, from: 1800, to: 1899, rank: 3, scale: 1.25 }, // Tian Shan
  { subject: 'tea', lon: 88.26, lat: 27.04, from: 1856, to: 1899, rank: 3 }, // Darjeeling
  { subject: 'elephant', lon: 78.0, lat: 13.0, from: 1800, to: 1899, rank: 2 }, // southern India
  { subject: 'camel', lon: 45.0, lat: 23.5, from: 1800, to: 1899, rank: 2 }, // Arabia
  { subject: 'camel', lon: 105.0, lat: 43.0, from: 1800, to: 1899, rank: 3 }, // Gobi caravans to Kiakhta
  { subject: 'fort', lon: 88.34, lat: 22.56, from: 1800, to: 1899, rank: 2 }, // Fort William, Calcutta
  { subject: 'fort', lon: 117.7, lat: 38.97, from: 1800, to: 1899, rank: 3 }, // Taku Forts
  { subject: 'mine', lon: 60.0, lat: 57.0, from: 1800, to: 1899, rank: 3 }, // Ural iron and gold
  { subject: 'railway', lon: 75.0, lat: 55.0, from: 1896, to: 1899, rank: 2 }, // Trans-Siberian, West Siberian line
  { subject: 'railway', lon: 133.3, lat: 46.5, from: 1897, to: 1899, rank: 2 }, // Trans-Siberian, Ussuri line
  { subject: 'railway', lon: 139.7, lat: 35.5, from: 1872, to: 1899, rank: 3 }, // Japan, Tokyo to Yokohama
  { subject: 'explorer_camp', lon: 92.0, lat: 38.0, from: 1870, to: 1888, rank: 2 }, // Przhevalsky in Central Asia
  { subject: 'explorer_camp', lon: 83.0, lat: 39.0, from: 1895, to: 1899, rank: 3 }, // Hedin in the Taklamakan
  { subject: 'sugar_cane', lon: 112.5, lat: -7.6, from: 1830, to: 1899, rank: 3 }, // Java (Cultivation System)
  // Africa
  { subject: 'explorer_camp', lon: -4.5, lat: 13.0, from: 1805, to: 1806, rank: 2 }, // Mungo Park on the Niger
  { subject: 'explorer_camp', lon: 25.85, lat: -17.9, from: 1855, to: 1864, rank: 1 }, // Livingstone at Victoria Falls
  { subject: 'explorer_camp', lon: 34.5, lat: -12.0, from: 1859, to: 1873, rank: 2 }, // Livingstone at Lake Nyasa
  { subject: 'explorer_camp', lon: 29.6, lat: -4.9, from: 1869, to: 1873, rank: 2 }, // Livingstone and Stanley at Ujiji
  { subject: 'explorer_camp', lon: 33.2, lat: 0.4, from: 1858, to: 1863, rank: 2 }, // Speke at the source of the Nile
  { subject: 'explorer_camp', lon: 18.0, lat: -3.0, from: 1874, to: 1877, rank: 3 }, // Stanley down the Congo
  { subject: 'mountains', lon: 39.0, lat: 11.0, from: 1800, to: 1899, rank: 2, scale: 1.25 }, // Abyssinian Highlands
  { subject: 'mountains', lon: -5.0, lat: 31.5, from: 1800, to: 1899, rank: 3, scale: 1.25 }, // Atlas
  { subject: 'sugar_cane', lon: 57.5, lat: -20.3, from: 1815, to: 1899, rank: 3 }, // Mauritius
  { subject: 'sugar_cane', lon: 31.0, lat: -29.5, from: 1850, to: 1899, rank: 3 }, // Natal
  { subject: 'railway', lon: 22.0, lat: -32.5, from: 1885, to: 1899, rank: 2 }, // Cape Town to Kimberley
  // North America
  { subject: 'statue_of_liberty', lon: -74.045, lat: 40.689, from: 1886, to: 1899, rank: 1 }, // Statue of Liberty
  { subject: 'brooklyn_bridge', lon: -73.997, lat: 40.706, from: 1883, to: 1899, rank: 1 }, // Brooklyn Bridge
  { subject: 'canal', lon: -75.5, lat: 43.1, from: 1825, to: 1899, rank: 1 }, // Erie Canal
  { subject: 'factory', lon: -71.3, lat: 42.64, from: 1823, to: 1899, rank: 2 }, // Lowell mills
  { subject: 'railway', lon: -77.0, lat: 39.3, from: 1830, to: 1899, rank: 2 }, // Baltimore and Ohio
  { subject: 'mine', lon: -76.2, lat: 40.7, from: 1820, to: 1899, rank: 3 }, // Pennsylvania anthracite
  { subject: 'mine', lon: -120.9, lat: 38.8, from: 1848, to: 1860, rank: 1 }, // California gold rush
  { subject: 'mine', lon: -119.65, lat: 39.3, from: 1859, to: 1880, rank: 3 }, // Comstock Lode
  { subject: 'cotton', lon: -83.0, lat: 33.0, from: 1800, to: 1899, rank: 2 }, // Georgia and South Carolina upland cotton
  { subject: 'sugar_cane', lon: -91.0, lat: 30.0, from: 1800, to: 1899, rank: 3 }, // Louisiana sugar
  { subject: 'sugar_cane', lon: -77.3, lat: 18.1, from: 1800, to: 1899, rank: 3 }, // Jamaica
  { subject: 'wheat', lon: -88.0, lat: 40.5, from: 1840, to: 1899, rank: 3 }, // Illinois prairie wheat
  { subject: 'explorer_camp', lon: -110.0, lat: 46.0, from: 1804, to: 1806, rank: 1 }, // Lewis and Clark
  { subject: 'explorer_camp', lon: -98.0, lat: 69.0, from: 1845, to: 1848, rank: 2 }, // Franklin's last expedition
  { subject: 'mountains', lon: -114.0, lat: 46.0, from: 1800, to: 1899, rank: 1, scale: 1.25 }, // Rocky Mountains
  { subject: 'fort', lon: -79.87, lat: 32.75, from: 1829, to: 1899, rank: 3 }, // Fort Sumter
  { subject: 'fort', lon: -122.66, lat: 45.62, from: 1825, to: 1860, rank: 3 }, // Fort Vancouver (Hudson's Bay Company)
  { subject: 'fort', lon: -123.24, lat: 38.51, from: 1812, to: 1841, rank: 3 }, // Fort Ross (Russian America)
  // South America
  { subject: 'mountains', lon: -69.0, lat: -25.0, from: 1800, to: 1899, rank: 1, scale: 1.25 }, // Andes
  { subject: 'mine', lon: -65.75, lat: -19.6, from: 1800, to: 1899, rank: 2 }, // Potosi silver
  { subject: 'mine', lon: -69.8, lat: -20.3, from: 1880, to: 1899, rank: 3 }, // Atacama nitrates
  { subject: 'sugar_cane', lon: -35.5, lat: -8.3, from: 1800, to: 1899, rank: 2 }, // Pernambuco
  { subject: 'sheep', lon: -56.0, lat: -33.0, from: 1850, to: 1899, rank: 3 }, // Uruguay
  { subject: 'wheat', lon: -61.5, lat: -31.5, from: 1880, to: 1899, rank: 2 }, // Santa Fe colonies, Argentina
  { subject: 'railway', lon: -79.6, lat: 9.2, from: 1855, to: 1899, rank: 2 }, // Panama Railroad
  { subject: 'explorer_camp', lon: -66.0, lat: 5.0, from: 1800, to: 1800, rank: 2 }, // Humboldt on the Orinoco
  // Oceania
  { subject: 'mountains', lon: 150.0, lat: -27.0, from: 1800, to: 1899, rank: 2, scale: 1.25 }, // Great Dividing Range
  { subject: 'forest', lon: 146.5, lat: -42.0, from: 1800, to: 1899, rank: 2 }, // Van Diemen's Land
  { subject: 'forest', lon: 174.0, lat: -36.0, from: 1800, to: 1899, rank: 2 }, // kauri forest, New Zealand
  { subject: 'explorer_camp', lon: 150.3, lat: -33.6, from: 1813, to: 1815, rank: 2 }, // crossing the Blue Mountains
  { subject: 'explorer_camp', lon: 141.5, lat: -24.0, from: 1860, to: 1861, rank: 2 }, // Burke and Wills
  { subject: 'mine', lon: 143.85, lat: -37.55, from: 1851, to: 1890, rank: 1 }, // Victorian gold rush, Ballarat
  { subject: 'mine', lon: 169.4, lat: -45.1, from: 1861, to: 1870, rank: 3 }, // Otago gold rush
  { subject: 'wheat', lon: 138.6, lat: -34.0, from: 1850, to: 1899, rank: 2 }, // South Australian wheat
  { subject: 'railway', lon: 147.4, lat: -35.1, from: 1883, to: 1899, rank: 3 }, // Sydney and Melbourne
  // Today (2000 on): gilt line art, few drawings. The shared rows above add Giza and the Suez and Panama canals.
  { subject: 'pudong', lon: 121.5, lat: 31.24, from: 2015, to: STILL, rank: 1 }, // Pudong, Shanghai (Shanghai Tower 2015)
  { subject: 'hydro_dam', lon: 111.0, lat: 30.82, from: 2006, to: STILL, rank: 1 }, // Three Gorges Dam
  { subject: 'hydro_dam', lon: -54.59, lat: -25.41, from: 1984, to: STILL, rank: 1 }, // Itaipu Dam
  { subject: 'hydro_dam', lon: 35.09, lat: 11.21, from: 2022, to: STILL, rank: 2 }, // Grand Ethiopian Renaissance Dam
  { subject: 'launch_site', lon: 63.34, lat: 45.96, from: 1957, to: STILL, rank: 1 }, // Baikonur Cosmodrome
  { subject: 'launch_site', lon: -80.6, lat: 28.5, from: 1958, to: STILL, rank: 1 }, // Cape Canaveral
  { subject: 'launch_site', lon: -52.77, lat: 5.24, from: 1968, to: STILL, rank: 1 }, // Kourou, Guiana Space Centre
  { subject: 'launch_site', lon: 80.23, lat: 13.72, from: 1979, to: STILL, rank: 3 }, // Sriharikota
  { subject: 'great_wall', lon: 116.02, lat: 40.36, from: 1505, to: STILL, rank: 1 }, // Ming wall at Badaling
  { subject: 'container_port', lon: 103.75, lat: 1.27, from: 1972, to: STILL, rank: 1 }, // Singapore
  { subject: 'container_port', lon: 4.05, lat: 51.95, from: 1967, to: STILL, rank: 1 }, // Rotterdam
  { subject: 'container_port', lon: 122.07, lat: 30.62, from: 2005, to: STILL, rank: 2 }, // Yangshan, Shanghai
  { subject: 'container_port', lon: -118.22, lat: 33.75, from: 1962, to: STILL, rank: 2 }, // Los Angeles and Long Beach
  { subject: 'container_port', lon: 31.03, lat: -29.87, from: 1977, to: STILL, rank: 2 }, // Durban
  { subject: 'container_port', lon: -46.3, lat: -23.97, from: 1981, to: STILL, rank: 2 }, // Santos
  { subject: 'container_port', lon: 144.91, lat: -37.84, from: 1969, to: STILL, rank: 2 }, // Melbourne
  { subject: 'container_port', lon: -5.5, lat: 35.88, from: 2007, to: STILL, rank: 3 }, // Tanger Med
  { subject: 'container_ship', lon: 85.0, lat: 3.0, from: 1968, to: STILL, rank: 2 }, // Indian Ocean, Asia to Europe
  { subject: 'container_ship', lon: -160.0, lat: 38.0, from: 1968, to: STILL, rank: 2 }, // North Pacific
  { subject: 'container_ship', lon: -40.0, lat: 42.0, from: 1966, to: STILL, rank: 2 }, // North Atlantic
  { subject: 'offshore_wind', lon: 7.85, lat: 55.5, from: 2002, to: STILL, rank: 1 }, // Horns Rev, North Sea
  { subject: 'offshore_wind', lon: -2.98, lat: 58.2, from: 2019, to: STILL, rank: 2 }, // Beatrice, Moray Firth
  { subject: 'wind_farm', lon: -100.54, lat: 32.45, from: 2009, to: STILL, rank: 2 }, // Roscoe, Texas
  { subject: 'wind_farm', lon: 97.0, lat: 40.5, from: 2010, to: STILL, rank: 3 }, // Jiuquan wind base, Gansu
  { subject: 'solar_park', lon: -6.86, lat: 31.02, from: 2016, to: STILL, rank: 1 }, // Noor Ouarzazate, Morocco
  { subject: 'solar_park', lon: 71.92, lat: 27.54, from: 2018, to: STILL, rank: 2 }, // Bhadla, Rajasthan
  { subject: 'bullet_train', lon: 136.9, lat: 35.17, from: 1964, to: STILL, rank: 2 }, // Tokaido Shinkansen
  { subject: 'bullet_train', lon: -4.5, lat: 38.7, from: 1992, to: STILL, rank: 2 }, // AVE Madrid-Seville
  { subject: 'cable_bridge', lon: 12.84, lat: 55.57, from: 2000, to: STILL, rank: 2 }, // Oresund Bridge
  { subject: 'cable_bridge', lon: 113.75, lat: 22.25, from: 2018, to: STILL, rank: 3 }, // Hong Kong-Zhuhai-Macau Bridge
  { subject: 'radio_telescope', lon: 106.86, lat: 25.65, from: 2016, to: STILL, rank: 2 }, // FAST, Guizhou
  { subject: 'radio_telescope', lon: -67.75, lat: -23.03, from: 2013, to: STILL, rank: 2 }, // ALMA, Atacama
  { subject: 'radio_telescope', lon: 21.44, lat: -30.71, from: 2018, to: STILL, rank: 2 }, // MeerKAT, Karoo
  { subject: 'radio_telescope', lon: 116.64, lat: -26.7, from: 2012, to: STILL, rank: 2 }, // ASKAP, Murchison
  { subject: 'radio_telescope', lon: -66.75, lat: 18.34, from: 1963, to: 2020, rank: 3 }, // Arecibo (collapsed 2020)
  { subject: 'research_station', lon: 166.67, lat: -77.85, from: 1956, to: STILL, rank: 1 }, // McMurdo Station
  { subject: 'research_station', lon: 123.33, lat: -75.1, from: 2005, to: STILL, rank: 2 }, // Concordia Station
  { subject: 'research_station', lon: -26.2, lat: -75.6, from: 2012, to: STILL, rank: 2 }, // Halley VI
  { subject: 'research_station', lon: 11.93, lat: 78.92, from: 1968, to: STILL, rank: 2 }, // Ny-Alesund, Svalbard
  { subject: 'rainforest', lon: -63.0, lat: -5.0, from: 2000, to: STILL, rank: 1 }, // Amazon
  { subject: 'rainforest', lon: 23.0, lat: 0.5, from: 2000, to: STILL, rank: 1 }, // Congo Basin
  { subject: 'rainforest', lon: 114.5, lat: 1.0, from: 2000, to: STILL, rank: 3 }, // Borneo
  { subject: 'coral_reef', lon: 147.0, lat: -18.0, from: 2000, to: STILL, rank: 1 }, // Great Barrier Reef
  { subject: 'coral_reef', lon: -87.8, lat: 17.3, from: 2000, to: STILL, rank: 2 }, // Mesoamerican Barrier Reef, Belize
  { subject: 'opera_house', lon: 151.21, lat: -33.86, from: 1973, to: STILL, rank: 1 }, // Sydney Opera House
];
