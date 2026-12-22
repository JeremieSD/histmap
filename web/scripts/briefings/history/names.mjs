// The name of a state of the border data for a reader. The data mixes many sources: "Libya (IT)" under "Italy",
// "Peshemegs", "Zambia" in 1938, and in 1895 Iran and the Dutch East Indies have each other's name. The colours come
// from the names of the data, so only the label changes here. A name with no entry stays as it is.

/** name -> label in all years; the ruler is not shown when the label is in WHOLE. */
const NAMES = {
  // Rulers, and states that have the same name as a ruler.
  'United Kingdom of Great Britain and Ireland': 'United Kingdom', USA: 'United States', 'United States of America': 'United States',
  USSR: 'Soviet Union', 'Union of Soviet Socialist Republics': 'Soviet Union', Neterlands: 'Netherlands',
  'French Third Republic': 'France', 'Second French Empire': 'France', 'Kingdom of France': 'France', 'Spanish Habsburg': 'Spain',
  // Spelling.
  'Polish-Lithuania Kingdom': 'Poland–Lithuania', 'Polish-Lithuanian Commonwealth': 'Polish–Lithuanian Commonwealth', 'Mamluke Sultanate': 'Mamluk Sultanate',
  Samis: 'Sámi', Sami: 'Sámi', Peshemegs: 'Pechenegs', Castille: 'Castile', Castilla: 'Castile', Aragón: 'Aragon', Burgandy: 'Burgundy', Maori: 'Māori',
  'Free Orange State': 'Orange Free State', 'Sultinate of Zanzibar': 'Sultanate of Zanzibar', 'Quazaq Khanate': 'Kazakh Khanate', Karkhanids: 'Kara-Khanids',
  'Futa Jalon': 'Futa Jallon', 'Gambia, The': 'The Gambia', Cyraneica: 'Cyrenaica', Tripolitana: 'Tripolitania', Chámpa: 'Champa', Harapunchai: 'Hariphunchai', Haripuñjaya: 'Hariphunchai',
  'Mayan City-States': 'Maya city-states', 'Itza Mayans': 'Itza Maya', 'Mosquito Kingdom': 'Miskito Kingdom', 'Jesuit Reducciones': 'Jesuit missions', 'Chinese Warlords': 'Chinese warlords',
  'central Asian khanates': 'Central Asian khanates', 'Greek City-States': 'Greek city-states', 'Slavonic tribes': 'Slavic tribes', 'Kingdom of Luang Phrabang': 'Kingdom of Luang Prabang', Pagan: 'Pagan Kingdom',
  // Names that a reader knows.
  'Austria Hungary': 'Austria-Hungary', 'Austro-Hungarian Empire': 'Austria-Hungary', 'Tsardom of Muscovy': 'Tsardom of Russia', 'Old Kingdom of Norway': 'Kingdom of Norway', Siberians: 'Peoples of Siberia',
  'Weimar Republic': 'Germany', 'German Democratic Republic': 'East Germany', 'Kingdom of Alba': 'Scotland (Alba)', 'Kingdom of Monaco': 'Principality of Monaco', Irlanda: 'Gaelic Ireland',
  'Second Republic of Austria': 'Austria', 'Hungarian Republic': 'Hungary', 'Eastern Hungarian Kingdom': 'Transylvania', Boihaenum: 'Boii', 'Spanish Nationalists': 'Nationalist Spain',
  'First Hellenic Republic': 'Greece', 'Second Hellenic Republic': 'Greece', 'Third Hellenic Republic': 'Greece', 'Former Yugoslav Republic of Macedonia': 'Macedonia', 'Socialist Federal Republic of Yugoslavia': 'Yugoslavia',
  "People's Socialist Republic of Albania": 'Albania', 'Caucasian Iberia': 'Iberia (Caucasus)', 'Sultanate of Rum': 'Seljuk Sultanate of Rum',
  'Safavid Dynasty': 'Safavid Iran', 'Pahlavi Dynasty': 'Pahlavi Iran', 'Iraqi Republic': 'Iraq', 'Second Syrian Republic': 'Syria', "Arab Socialist Ba'ath Party": 'Syria', 'Gaza/Hamas': 'Gaza (Hamas)',
  'Muhammad Ali dynasty': 'Egypt (Muhammad Ali)', 'Khedivate of Egypt': 'Egypt', 'Emirate of Diriyah': 'First Saudi state (Diriyah)', "People's Democratic Republic of Yemen": 'South Yemen', 'Yarubid dynasty': 'Oman (Yaruba imams)',
  'House of Khalifa': 'Bahrain', 'Kingdom of Bahrain': 'Bahrain', 'State of Qatar': 'Qatar', 'State of Kuwait': 'Kuwait', 'State of Israel': 'Israel', 'State of Eritrea': 'Eritrea', 'Trucial Oman': 'Trucial States',
  "People's Democratic Republic of Algeria": 'Algeria', 'Libyan Arab Republic': 'Libya', Idrisids: 'Idrisid dynasty', 'Saadi Sultanate': 'Morocco (Saadi sultans)', Songhai: 'Songhai Empire', 'Tukular Caliphate': 'Toucouleur Empire', Air: 'Aïr Sultanate',
  'Wadai Empire': 'Wadai Sultanate', 'Funj Sultanate': 'Funj Sultanate (Sennar)', 'West African cereal farmers': 'Farming peoples', "Republic of Côte d'Ivoire": 'Ivory Coast', 'Republic of the Niger': 'Niger',
  Axum: 'Kingdom of Aksum', 'Kingdom of Axum': 'Kingdom of Aksum', Awsa: 'Sultanate of Aussa', 'Italian Africa': 'Italian colonies', Mwenemutapa: 'Mutapa Empire', Lozi: 'Lozi Kingdom', Barotse: 'Lozi Kingdom', Ndebele: 'Ndebele Kingdom', Yeke: 'Yeke Kingdom',
  'Islamic city-states': 'Swahili city-states', Luba: 'Luba Empire', Teke: 'Teke Kingdom', 'Mirambo Unyanyembe Ukimbu': 'Nyamwezi states', 'Natalia Republic': 'Natal',
  Palas: 'Pala Empire', 'Great Mongol State': 'Mongolia', 'Nara Japan': 'Japan', 'Manchu Empire': 'Qing China', 'Qing Dynasty': 'Qing China', 'Kimek-Kipchak confederation': 'Kimeks and Kipchaks', 'Khanate of the Golden Horde': 'Golden Horde',
  'Malaysian Islamic states': 'Islamic states of the Malay islands', 'Lavo Kingdom': 'Lavo (Lopburi)', 'Khmer Rouge': 'Democratic Kampuchea (Khmer Rouge)', 'Communist Laos': 'Laos', 'Communist Cuba': 'Cuba',
  'Democratic Republic of Vietnam': 'North Vietnam', 'Republic of Vietnam': 'South Vietnam', "Democratic People's Republic of Korea": 'North Korea', 'Republic of Korea': 'South Korea',
  'Commonwealth of Australia': 'Australia', 'Commonwealth of Dominica': 'Dominica', 'Commonwealth of The Bahamas': 'The Bahamas', 'Saint Vincent': 'Saint Vincent and the Grenadines', 'Republic of Trinidad and Tobago': 'Trinidad and Tobago',
  'English Colonial Empire': 'English colonies', 'Cuban Nationalists': 'Cuban rebels', 'Federated Republic of Mexico': 'Mexico', 'Republic of New Granada': 'New Granada (Colombia)', 'Río de la Plata': 'United Provinces of the Río de la Plata',
  'Livonian Conference': 'Livonian Confederation', 'Small Horde': 'Little Nogai Horde', 'Barghawata Conference': 'Barghawata Confederacy', 'Ato trading confederacy': 'Aro Confederacy', 'Turcik tribes': 'Turkic tribes', 'M?ori': 'Māori',
  Obiwa: 'Ojibwe', Chiangmai: 'Chiang Mai', Cayenne: 'French Guiana', 'Republic of Uryankhay': 'Tuva', 'Sikkim (Indian princely state)': 'Sikkim', 'Omani Slave Coast': 'Omani coast of East Africa', 'Qatar Dynasty': 'Qatar (Al Thani)', Danemark: 'Denmark',
  'Konbaung Dynasty': 'Burma (Konbaung dynasty)', 'Lê Dynasty': 'Đại Việt (Lê dynasty)', 'Pampas cultures': 'Peoples of the Pampas and Patagonia', 'Communist Party of China': 'Communist areas of China', 'Estado Novo': 'Angola',
  'Brazilian Republic': 'Brazil', 'Unitary State of Brazil': 'Brazil', 'Viceroyalty of New Spain': 'New Spain', 'Viceroyalty of Brazil': 'Brazil',
};

/** Names that already say who rules, or whose ruler in the data only confuses. */
const WHOLE = {
  'Germany (Soviet)': 'Soviet zone of Germany', 'Germany (USA)': 'American zone of Germany', 'Germany (UK)': 'British zone of Germany', 'Germany (France)': 'French zone of Germany',
  'Zaire (Belgium)': 'Belgian Congo', 'Korea (USSR)': 'Soviet zone of Korea', 'Korea (USA)': 'American zone of Korea', 'Japan (USA)': 'Japan under US occupation', 'German E. Africa (Tanganyika)': 'German East Africa',
  'Holy Roman Empire Minor States': 'Small states of the Holy Roman Empire', 'House of Jagiellon': 'Poland–Lithuania', 'Rome (Diocletianus)': 'Roman Empire', 'Teutonic Order': 'Teutonic Order', 'Grand Duchy of Lithuania': 'Grand Duchy of Lithuania',
  'Duchy of Burgundy': 'Duchy of Burgundy', 'West Franks': 'West Francia', Phoenicia: 'Phoenicia', 'French Mandate for Syria and Lebanon': 'French Mandate for Syria and Lebanon', Mesopotamia: 'Iraq (British Mandate)', 'Mesopotamia (GB)': 'Iraq (British Mandate)',
  'British Protectorate': 'British protectorates in southern Arabia', 'Anglo-Egyptian Sudan': 'Anglo-Egyptian Sudan', 'Kuril Islands': 'Kuril Islands (claimed by Russia and Japan)', 'Rio De Oro': 'Spanish Sahara (Spain)', 'British Raj': 'British India', 'Kingdom of Great Britain': 'Great Britain', 'Kingdom of Spain': 'Spain', 'Kingdom of Portugal': 'Portugal', 'New France': 'French colonies', 'French India': 'French colonies',
  'Portuguese Africa': 'Portuguese colonies', 'Portuguese Colonies': 'Portuguese colonies', 'Southern Cameroon': 'British Cameroons', 'New Hebrides': 'New Hebrides (United Kingdom and France)', 'Dutch Guinea': 'Dutch New Guinea (Netherlands)',
};

/** [name, first year, last year, label or null = no name]: a name of another time, or a mistake of the data. */
const IN_YEARS = [
  ['Qajar Dynasty', 1895, 1895, 'Dutch East Indies (Netherlands)'], ['Dutch East Indies', 1895, 1895, 'Qajar Iran'], ['Qajar Dynasty', 1789, 1925, 'Qajar Iran'],
  ['Kingdom of Italy', 500, 774, 'Lombard Kingdom'], ['Rome', -2999, -27, 'Roman Republic'], ['Celtic kingdoms', 1000, 1700, 'Gaelic kingdoms'],
  ['Swedish Empire', 1721, 1814, 'Sweden'], ['Denmark-Norway', 1814, 2024, 'Denmark'], ['Denmark-Norway', 1500, 1813, 'Denmark–Norway'], ['Kingdom of Lithuania', 1900, 2024, 'Lithuania'], ['White Russia', 1920, 1921, 'Soviet Belarus'], ['White Russia', 1922, 1991, 'Soviet Union'],
  ['Serbs', 1800, 1918, 'Serbia'], ['Principality of Bulgaria', 1908, 1946, 'Bulgaria'], ['United Principalities of Moldavia and Wallachia', 1866, 1918, 'Romania'], ['United Principalities of Moldavia and Wallachia', 1859, 1865, 'Moldavia and Wallachia'],
  ['Serbia-Montenegro', 1992, 2002, 'Yugoslavia (Serbia and Montenegro)'], ['Serbia-Montenegro', 2003, 2006, 'Serbia and Montenegro'],
  ['Federal Republic of Germany', 1949, 1989, 'West Germany'], ['Federated Republic of Germany', 1949, 1989, 'West Germany'], ['Federal Republic of Germany', 1990, 2024, 'Germany'], ['Federated Republic of Germany', 1990, 2024, 'Germany'],
  ['Russian-occupied territories', 1991, 2024, 'Breakaway area with Russian support'], ['Halych-Volhynia occupation', 1100, 1300, null], ['Gharra', 1500, 1900, null],
  ['Israel', 1920, 1947, 'Mandatory Palestine (United Kingdom)'], ['United Arab Republic', 1962, 1971, 'Egypt (United Arab Republic)'],
  ['Burkina Faso', 1900, 1959, 'Upper Volta (France)'], ['Burkina Faso', 1960, 1983, 'Upper Volta'], ['Benin', 1890, 1959, 'Dahomey (France)'], ['Benin', 1960, 1974, 'Dahomey'], ['Dahomey', 1894, 1959, 'Dahomey (France)'], ['Republic of Benin', 1960, 1974, 'Dahomey'], ['Benin', 1100, 1889, 'Kingdom of Benin'], ['Togo', 1919, 1959, 'French Togoland'], ['Djibouti', 1880, 1976, 'French Somaliland'], ['Federal Republic of Somalia', 1960, 2011, 'Somalia'],
  ['Botswana', 1885, 1965, 'Bechuanaland (United Kingdom)'], ['Lesotho', 1884, 1965, 'Basutoland (United Kingdom)'], ['Eswatini', 1968, 2017, 'Swaziland'], ['Eswatini', 1890, 1967, 'Swaziland (United Kingdom)'], ['Swaziland', 1903, 1967, 'Swaziland (United Kingdom)'], ['Malawi', 1891, 1963, 'Nyasaland (United Kingdom)'], ['Zambia', 1890, 1963, 'Northern Rhodesia (United Kingdom)'],
  ['Zimbabwe', 1890, 1964, 'Southern Rhodesia (United Kingdom)'], ['Rhodesia', 1900, 1964, 'Southern Rhodesia (United Kingdom)'], ['Tanzania, United Republic of', 1919, 1963, 'Tanganyika (United Kingdom)'], ['Kenya', 1895, 1962, 'Kenya (United Kingdom)'], ['Uganda', 1894, 1961, 'Uganda (United Kingdom)'],
  ['Gabon', 1839, 1959, 'Gabon (France)'], ['Cameroon', 1916, 1959, 'French Cameroon'], ['Equatorial Guinea', 1900, 1967, 'Spanish Guinea'],
  ['Sri Lanka', 1800, 1971, 'Ceylon'], ['Kingdom of Bhutan', 1600, 1906, 'Bhutan'], ['Islamic Republic of Pakistan', 1947, 1955, 'Pakistan'], ['Bokhara Khanate', 1500, 1784, 'Khanate of Bukhara'], ['Bokhara Khanate', 1785, 1920, 'Emirate of Bukhara'],
  ['Republic of China', 1950, 2024, 'Republic of China (Taiwan)'], ['Middag Kingdom', 1600, 1732, 'Kingdom of Middag'], ['Rattanakosin Kingdom', 1782, 1938, 'Siam'], ['Guiana', 1800, 1900, 'Dutch East Indies (Netherlands)'],
  ['Belize', 1862, 1972, 'British Honduras'], ['Guyana (Netherlands)', 1600, 1814, 'Dutch Guiana'], ['Guyana', 1600, 1814, 'Dutch Guiana'], ['Guyana', 1815, 1965, 'British Guiana'], 
  ['Empire of Haiti', 1807, 1848, 'Haiti'], ['Empire of Haiti', 1860, 1932, 'Haiti'], ['Haiti', 1697, 1803, 'Saint-Domingue (France)'], ['Argentine Confederation', 1862, 1930, 'Argentina'], ['Viceroyalty of New Spain', 1822, 1900, 'Mexico'], ['Viceroyalty of New Granada', 1821, 1822, 'Gran Colombia'], ['Viceroyalty of New Granada', 1823, 1900, null], ['Papua New Guinea', 1884, 1905, 'British New Guinea'], ['Papua New Guinea', 1906, 1974, 'Papua and New Guinea (Australia)'],
  ['Kingdom of Poland', 900, 1024, 'Duchy of Poland'], ['Russian Empire', 1918, 1921, 'Soviet Russia'], ['Austrian Netherlands', 1795, 1814, 'France'], ['Republic of Kraków', 1847, 1918, 'Austria'], ['Hungarian Nationalists', 1848, 1849, 'Hungary'], ['Hungarian Nationalists', 1956, 1956, 'Hungarian rebels'],
  ['Socialist Republic of Romania', 1947, 1964, "Romanian People's Republic"], ['Bulgar Khanate', 1018, 1184, 'Byzantine Empire'], ['Bulgar Khanate', 1185, 1396, 'Second Bulgarian Empire'], ['Bulgar Khanate', 1397, 1800, 'Ottoman Empire'], ['Chelmia', 0, 2024, null], ['Buwayhid Emirates', 1063, 1300, null],
  ['Kingdom of Naples (Napoleonic)', 1700, 1805, 'Kingdom of Naples'], ['House of Bourbon', 1500, 1589, 'Navarre'], ['Kingdom of Great Britain', 1801, 1900, 'United Kingdom'], ['Ottoman Sultanate', 1922, 1930, 'Turkey'], ['Yugoslavia', 1941, 1944, 'German-occupied Serbia'],
  ['Serbia', 1992, 2002, 'Yugoslavia (Serbia and Montenegro)'], ['Montenegro', 1992, 2002, 'Yugoslavia (Serbia and Montenegro)'], ['Turkish Republic of Northern Cyprus', 1974, 1982, 'Area held by Turkey'], ['Azerbaijan', 1920, 1936, 'Soviet Armenia and Azerbaijan'],
  ['Mesopotamia (GB)', 1920, 1931, 'Iraq and Transjordan (British mandates)'], ['Mesopotamia (GB)', 1932, 1945, 'Iraq and Transjordan'], ['Sasanian Empire', 652, 750, 'Umayyad Caliphate'], ['North Yemen', 1918, 1961, 'Kingdom of Yemen'],
  ['Mali Federation', 1961, 2024, 'Mali'], ['Mali', 1890, 1959, 'French Sudan (France)'], ['Mali', 1235, 1670, 'Mali Empire'], ['Zaire', 1908, 1959, 'Belgian Congo'], ['Zaire', 1960, 1970, 'Democratic Republic of the Congo'], ['Central African Republic', 1900, 1959, 'Ubangi-Shari (France)'],
  ['Congo', 1400, 1889, 'Kingdom of Kongo'], ['Congo', 1890, 1913, null], ['Congo', 1914, 1959, 'Middle Congo (France)'], ['Western Sahara', 1884, 1975, 'Spanish Sahara (Spain)'], ['Algeria', 1900, 1961, 'Algeria (France)'], ['Tunisia', 1881, 1955, 'Tunisia (France)'], ['Saadi Sultanate', 1660, 1700, 'Morocco'],
  ['Togoland', 1884, 1916, 'Togoland (Germany)'], ['British Gold Coast', 1850, 1956, 'Gold Coast (United Kingdom)'], ['British Gold Coast', 1957, 2024, 'Ghana'], ['Sierra Leone', 1808, 1960, 'Sierra Leone (United Kingdom)'], ['Gambia, The', 1821, 1964, 'The Gambia (United Kingdom)'],
  ['Burundi', 1919, 1961, 'Burundi (Belgium)'], ['Sudan', 1899, 1955, 'Anglo-Egyptian Sudan'], ['Tanzania', 1961, 1963, 'Tanganyika'], ['Angola', 1800, 1974, 'Angola (Portugal)'], ["People's Republic of Angola", 1992, 2024, 'Angola'], ['Mozambique', 1800, 1974, 'Mozambique (Portugal)'], ["People's Republic of Zanzibar", 1856, 1963, 'Sultanate of Zanzibar'],
  ['Bangladesh', 1858, 1946, 'British India'], ['Pakistan', 1858, 1946, 'British India'], ['Sui Dynasty', 618, 907, 'Tang China'], ['Sui Empire', 618, 907, 'Tang China'], ['Liao', 1125, 1233, 'Jin dynasty'], ['Liao', 1234, 1300, 'Mongol Empire'], ['Chinese Warlords', 1937, 1945, 'Republic of China'], ['Chinese warlords', 1937, 1945, 'Republic of China'], ['Kuomintang', 1912, 1949, 'Republic of China'],
  ['Khmer Empire', 1500, 1866, 'Cambodia'], ['Ngô Dynasty', 939, 967, 'Đại Việt (Ngô dynasty)'], ['Ngô Dynasty', 968, 1400, 'Đại Việt'], ['Vietnam', 1955, 1974, 'South Vietnam'], ['Fiji', 1874, 1969, 'Fiji (United Kingdom)'], ['Republic of Fiji', 1970, 1986, 'Fiji'], ['Quebec', 1763, 1866, 'Canada (United Kingdom)'],
];

const belize = (x, y, year) => x > -90 && x < -87 && y > 15 && y < 19 && year < 1862;
const channel = (x, y, year) => x < -77.3 && y > 6.9 && year >= 1903;
/** Mistakes of the data that only the place shows: [name, test(lon, lat, year) of the middle of the area, label or null]. */
const IN_PLACES = [
  // Europe and the Near East.
  ['Kingdom of England', (_, y, year) => y > 54 && year >= 1603, 'England and Scotland'], ['First Hellenic Republic', (x) => x < 15, 'Palatinate (Bavaria)'], ['Nazi Germany', (_, y, year) => y < 49.3 && year === 1936, null], ['Greenland', (x) => x > -10, 'Denmark'], ['Netherlands', (x, y) => x > 5.6 && y < 50.3, 'Luxembourg'],
  ['Greece', (_, y, year) => y > 40 && year < 1912, 'Ottoman Empire'], ['Bulgaria', (_, y) => y < 36, 'Ottoman Empire'], ['Principality of Bulgaria', (_, y) => y < 36, 'Ottoman Empire'], ['Bulgars', (x, y, year) => x < 32 && y < 47 && year >= 681, 'First Bulgarian Empire'], ['Kazakh Khanate', (x, y, year) => x < 48 && y < 43 && year >= 1800, 'Russian Empire'], ['Dutch East Indies', (x, y) => x > 43 && x < 50 && y > 40, 'Russian Empire'], ['Qajar Dynasty', (x, y, year) => x < 48 && y > 40 && year >= 1813, 'Russian Empire'],
  ['Serbia-Montenegro', (x, _, year) => x < 19.5 && year < 1995, 'Yugoslavia and Serb forces'], ['Mujahideen', (x) => x < 45, 'Syrian rebels'], ['Mujahideen', () => true, 'Afghan mujahideen'], ['Kingdom of Great Britain', (x, y) => x > 42 && x < 50 && y > 11 && y < 16, 'Aden (United Kingdom)'],
  ['Sultanate of Muscat and Oman', (x, y) => x < 49 && y > 28, 'Kuwait'], ['Sultanate of Muscat and Oman', (x, y) => x < 52 && y > 24 && y < 27, 'Qatar'],
  // Africa.
  ['Kingdom of Lunda', (x) => x < 15, 'Kingdom of Kongo'], ['Kingdom of Spain', (x, y) => x > 5 && x < 15 && y < 5, 'Spanish Guinea'], ['Belgian Congo', (x, _, year) => x > 28 && year >= 1960, 'Ruanda-Urundi (Belgium)'], ['Rhodesia', (_, y, year) => y > -17 && year < 1923, 'Rhodesia (British South Africa Company)'],
  ['Italian Africa', (x, y) => x > 30 && y > 12, 'Eritrea (Italy)'], ['Italian Africa', (x) => x > 30, 'Italian Somaliland'], ['Italian Africa', () => true, 'Libya (Italy)'], ['South Africa', (x, y, year) => x < 20 && y > -28.5 && year > 1919 && year < 1990, 'South West Africa (South Africa)'], ['South Africa', (x, y) => x > 45 && y > -12, 'Seychelles (United Kingdom)'],
  ...['French Indochina', 'New Caledonia'].flatMap((n) => [[n, (x, y) => x > 50 && x < 60 && y < 0, 'Réunion (France)'], [n, (x) => x > 40 && x < 50, 'Comoros (France)'], [n, (x) => x > 74 && x < 95, 'French India'], [n, (x, _, year) => x > 160 && year < 1946, 'New Caledonia (France)']]), ['French Indochina', (_, __, year) => year < 1884, 'French Cochinchina and Cambodia'],
  // Asia and the Pacific.
  ['British Raj', (x, y) => x > 79.6 && x < 82.5 && y < 10, 'Ceylon (United Kingdom)'], ['Bundelkhand', (x) => x > 83, 'Bengal (British East India Company)'], ['Pagan', (x, y, year) => year > 1297 && x < 94.2 && y > 19, 'Arakan'], ['Pagan', (_, __, year) => year > 1297, 'Burmese kingdoms'],
  ['Great Khanate', (x, y, year) => year >= 1392 && x > 124.3 && y < 40, 'Joseon'], ['Great Khanate', (x, y, year) => year >= 1368 && x > 124.3 && y < 40, 'Goryeo'], ['Great Khanate', (_, __, year) => year >= 1368, 'Ming China'], ['Communist Party of China', (x) => x < 95, 'Xinjiang'],
  ['Malaya', (x, _, year) => x < 108 && year < 1826, 'Malay sultanates'], ['Malaya', (x) => x < 108, 'British Malaya'], ['Malaya', (x, _, year) => x > 118 && year < 1878, 'Sultanate of Sulu'], ['Malaya', (_, __, year) => year < 1878, 'Sultanate of Brunei'], ['Malaya', (x) => x > 114.6, 'British North Borneo'], ['Malaya', () => true, 'British Borneo'],
  ['Malaysia', (x, _, year) => x < 108 && year < 1957, 'British Malaya'], ['Malaysia', (x, _, year) => x < 108 && year < 1963, 'Malaya'], ['Malaysia', (_, __, year) => year < 1963, 'British Borneo'], ['Commonwealth of Australia', (x, y) => x > 150 && y > -9, 'Papua New Guinea'],
  // The Americas.
  ...['Kingdom of Great Britain', 'United Kingdom', 'United Kingdom of Great Britain and Ireland'].map((n) => [n, belize, 'British settlement of Belize']), ['Virgin Islands (Danemark)', (x) => x < -65.5, 'Puerto Rico (Spain)'], ['Virgin Islands (Danemark)', () => true, 'Danish West Indies'], ['French Louisiana', (x) => x > -82, 'French colonies'],
  ['New Netherland', (_, y) => y < 0, 'Dutch Brazil'], ['New Netherland', (_, y) => y < 25, 'Dutch colonies'], ['Dutch East Indies', (x) => x < -40, 'Dutch Guiana'], ['Netherlands', (x) => x < 3, 'Dutch Gold Coast'], ['Polish-Lithuanian Commonwealth', (x) => x < 0, 'Courland'], ['Netherlands Antilles', (x, y, year) => x > -60 && y < 8 && year >= 1975, 'Suriname'], ['Netherlands Antilles', (x, y) => x > -60 && y < 8, 'Suriname (Netherlands)'],
  ['Saint Kitts', (x) => x < -64, 'United States Virgin Islands'], ['Saint Kitts', () => true, 'Saint Kitts and Nevis'], ['Republic of Colombia', (x, y, year) => channel(x, y, year) && x > -80.2 && x < -79.3 && y > 8.7, 'Panama Canal Zone (United States)'], ['Republic of Colombia', channel, 'Panama'], ['Republic of Baja California', (x) => x > -90, 'Nicaragua (William Walker)'],
  ['Viceroyalty of Peru', (_, y, year) => y < -30 && year >= 1811, 'Mapuche land'], ['Viceroyalty of Peru', (_, __, year) => year >= 1825, null], ['Pampas cultures', (x, y) => x > -58 && y > -35, 'Charrúa'],
  // More.
  ['British Gold Coast', (x) => x > 2.5, 'Nigeria (United Kingdom)'], ['Dutch East Indies', (x, y) => x < 40 && y < -20, 'Cape Colony (United Kingdom)'], ['United States', (x, y) => x > -15 && x < -5 && y < 12, 'Liberia (American settlers)'],
  ['United States of America', (x, y) => x > -15 && x < -5 && y < 12, 'Liberia (American settlers)'], ['Sotho', (_, y) => y > 0, null], ['Republic of Cabo Verde', (x) => x > 30, 'Comoros'], ['Republic of Cabo Verde', () => true, 'Cape Verde'], ['Luxembourg', (_, y) => y > 50.3, 'Spanish Netherlands'],
];

const tidy = (name) => name.normalize('NFC').replace(/\s+/g, ' ').trim();
const plain = (name) => NAMES[tidy(name)] ?? tidy(name);

/** "Gold Coast (British Empire)": the state, and who ruled it when that is another one. The input is a polygon of
 *  areas.mjs ({ name, ruler, year, box }) or only { name, ruler }. */
export function labelOf({ name, ruler, year, box }) {
  if (!name || name === '?') return null;
  const own = tidy(name);
  // "Libya (IT)" under "Italy": the short form in the name says the same as the ruler.
  const short = (ruler && own.replace(/\s*\([^()]*\)$/, '')) || own;
  for (const n of [own, short]) {
    const there = box && IN_PLACES.find(([x, test]) => x === n && test((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, year));
    if (there) return there[2];
    const then = year !== undefined && IN_YEARS.find(([x, from, to]) => x === n && year >= from && year <= to);
    if (then) return then[3];
    if (WHOLE[n]) return WHOLE[n];
  }
  // One area has the number "3" as its ruler.
  const over = ruler && !/^\d+$/.test(ruler) && plain(ruler);
  const state = plain(short);
  if (!over || over === state || state.startsWith(over)) return state;
  // "Cuba" under "Cuba (Spain)".
  return over.startsWith(state) ? over : `${state} (${over})`;
}
