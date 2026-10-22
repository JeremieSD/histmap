// Peoples, cultures and tribal areas of the border data that were not states (spec 2.4): they get no
// identity colour, only the terrain, as uncolonised land in strategy games. Plan I task 4.
// Rule: a people, language group, culture or way of life is not a state; a confederation or chiefdom with a
// named ruler and a seat (Iroquois, Powhatan, Zulu) is. A people area whose ruler is a state (a colony) is
// that state's land and keeps its ruler's colour (identity.js, isPeopleArea).
// The lists were made from test/fixtures/colours/names-all.json: every name that matches PEOPLE_PATTERN, the
// Aboriginal peoples of Australia and the native nations of the Americas of the 1492-1497 snapshots (by
// place and years), and the peoples of the other maps by hand. Doubtful calls have a one-line reason.
// Kept as states (doubtful calls, so not listed): Xhosa, Sotho, Muisca, Natchez, Calusa, Powhatan, Iroquois,
// Haudenosaunee, K'iche', Kaqchikel, Tz'utujil, Cholulteca, P’urhépecha, Chimú, Mayas, Itza Mayans,
// Scythians, Dacians, Xianbei, Wusun, Karluks, Qarlugs, Oghuz Turks, Tümed, Bulgars, Magyars, Khitans,
// Bavarians, Turingians, Salian Franks, Ripuarian Franks, Obotrites, Canaan, Etruscans, Samnites, Indus
// Valley Civilization, Indus valley civilization, Norte Chico, Olmec, Olmec Civilization, Chavin, Nazca,
// Veracruz civilization, Oxus, Palestinians, Kō Hawaiʻi Paeʻāina (Hawaiian Kingdom), Winaq Qo’ (Mam),
// Kanienʼkehá꞉ka (Mohawk), Onʌyote'a•ka (Oneida), Onöndowa'ga:' (Seneca), Onundagaonoga (Onondaga),
// Odǫhwęja:deˀ (Cayuga), Kimek-Kipchak confederation.

/** Matches the border names that are probably peoples; each match is in PEOPLES or NOT_PEOPLES (tested). */
export const PEOPLE_PATTERN = /hunter|gather|forager|nomad|tribe|culture|peoples?\b|aborigin|clans?\b|herders|pastoral|natives/i;

/** Names that match PEOPLE_PATTERN but are states: name -> reason. @type {Record<string, string>} */
export const NOT_PEOPLES = {
  "People's Republic of China": "a state (the pattern matches \"People's\")",
  "Mongolian People's Republic": "a state (the pattern matches \"People's\")",
  "People's Democratic Republic of Algeria": "a state (the pattern matches \"People's\")",
  "People's Republic of Angola": "a state (the pattern matches \"People's\")",
  "Democratic People's Republic of Korea": "a state (the pattern matches \"People's\")",
  "People's Democratic Republic of Yemen": "a state (the pattern matches \"People's\")",
  "People's Republic of Bulgaria": "a state (the pattern matches \"People's\")",
  "People's Republic of Bangladesh": "a state (the pattern matches \"People's\")",
  "People's Republic of Kampuchea": "a state (the pattern matches \"People's\")",
  "Hungarian People's Republic": "a state (the pattern matches \"People's\")",
  "People's Socialist Republic of Albania": "a state (the pattern matches \"People's\")",
  "Ukrainian People's Republic": "a state (the pattern matches \"People's\")",
  "People's Republic of Zanzibar": "a state (the pattern matches \"People's\")",
  'Rajput Clans and Small States': 'small Rajput kingdoms with rulers and seats (doubtful: also clans)',
  'Classic Veracruz Culture': 'El Tajín, a city-state with rulers (doubtful: named as a culture)',
};

/** Border `name`s (and rulers) that are peoples, not states. */
export const PEOPLES = new Set([
  // Names with people words (hunter-gatherers, nomads, tribes, cultures, peoples)
  'Anatolian tribes', // why: Bronze Age peoples of Anatolia outside the Hittite state
  'Beja people', // why: Beja chiefdoms, no one state
  'Donghu tribes', // why: a tribal confederation without a known ruler or seat
  ' Kelteminar culture', 'Aboriginal Tasmanians', 'Aboriginal tribes', 'Adena Culture',
  'Alluvial Lowland Mesolithic Hunter-Foragers', 'Amazon hunter-gatherers', 'Andean hunter-gatherers',
  'Arabian pastoral nomads', 'Archaic Amerindian hunter-gatherers', 'Arctic marine mammal hunters',
  'Australian aboriginal hunter-gatherers', 'Austro-Asiatic rice cultures', 'Baltic tribes', 'Bantu peoples',
  'Bell-shaped burials culture', 'Berber Tribes', 'Brushed Pottery culture', 'Caloosahatchee culture',
  'Cardial Ware culture', 'Caribbean hunter-gatherers', 'Catacomb culture', 'Chernoles culture',
  'Chinchorro culture', 'Coastal and Woodland Mesolithic Hunter-Foragers', 'Confederated Tribes of Grand Ronde',
  'Confederated Tribes of Siletz Indians', 'Confederated Tribes of Warm Springs', 'Dakapeng culture',
  'Dapenkeng culture', 'Desert hunter-gatherers', 'Eastern Masurian culture',
  'Eastern North American hunter-gatherers', 'Ethiopian Highland Peoples', 'Finno-Ugric taiga hunter-gatherers',
  'Fourche Maline Culture', 'Gandhara grave culture', 'Germanic tribes', 'Glades Culture', 'Hallstatt culture',
  'Highland Mesolithic Hunter-Foragers', 'Hopewell Culture', 'Hunters-gatherers', 'Iranian pastoralists',
  'Iron Age megalith cultures', 'Karasuk culture', 'Kelteminar culture', 'La Almagra culture', 'La Tène culture',
  'Late Jomon culture', 'Lusatian culture', 'Marksville Culture', 'Mesoamerican hunter-gatherers and maïze farmers',
  'Mill Creek Culture', 'Milograd culture', 'N. European Bronze Age cultures',
  'North American Pacific foraging, hunting and fishing peoples', 'Okhotsk culture',
  'Paleo-Siberian hunter-gatherers', 'Pampas cultures', 'Patagonian shellfish and marine mammal hunters',
  'Plain bison hunters', 'Plain-Pottery culture', 'Plateau fichers and hunter gatherers', 'Pomeranian culture ',
  'Poverty point culture', 'Proto-Altaic pastoralists', 'Proto-Scythian culture', 'Proto-Thai cultures',
  'Proto-Tibetan cultures', 'Saharan Nomadic Tribes', 'Saharan pastoral nomads', 'Salish & Kootenai Tribes',
  'Sambian-Nothangian culture', 'Savanna hunter-gatherers', 'Seminole Tribe of Florida (Big Cypress Reservation)',
  'Seminole Tribe of Florida (Brighton Reservation)', 'Seminole Tribe of Florida (Hollywood Reservation)',
  'Seminole Tribe of Florida (Immokalee Reservation)', 'Seminole Tribe of Florida (Tampa Reservation)',
  'Shellfish gatherers', 'Slavic tribes', 'Slavonic tribes', 'Stentinello culture',
  'Steppe Mesolithic Hunter-Foragers', 'Subarctic forest hunter-gatherers', 'Swift Creek Culture',
  'Taiwanese Tribes', 'Tamaulipeco tribes', 'Tasmanian hunter-gatherers', 'Tuareg Nomadic Tribes',
  'Tungusic Tribes', 'Turcik tribes', 'Urnfield cultures', 'Western Masurian culture', 'Yamnaya culture',
  // Peoples of Africa, the Near East and the Pacific
  'Arabs', 'Azandes', 'Bantu', 'Bedouins', 'Berbers', 'Cushites', 'Ethiopian highland farmers', 'Khoisan', 'M?ori',
  'Maize farmers', 'Malagasy', 'Mandes', 'Manioc farmers', 'Maori', 'Maoris', 'Māori', 'Neolithic Farmers', 'Nguni',
  'Oromo', 'Papuan neolithic farmers', 'Polynesians', 'Semites', 'Touareg', 'Tuaregs', 'Vazimba',
  'West African cereal farmers',
  // Peoples of Europe and the steppe
  'Akatziri', 'Angles', 'Balts', 'Bashkirs', 'Basques', 'Boii', 'Brythons', 'Caucasian Alans', 'Celtiberians',
  'Celts', 'Chuds', 'Cimerians', 'Curonians', 'Czechs', 'Dumonii', 'Durdzuks', 'East Getaes', 'Ests', 'Finns',
  'Geats', 'Guta', 'Karakalpaks', 'Karelians', 'Kryvichs', 'Kurs', 'Kurykans', 'Mari', 'Moravians', 'Mordvinians',
  'Norse', 'Norsemen', 'Northmen', 'Pechenegs', 'Permians', 'Peshemegs', 'Polanes', 'Polyanians', 'Proto-Slavs',
  'Prussians', 'Saami', 'Sabirs', 'Sami', 'Samis', 'Samoyèdes', 'Sarmates', 'Saxons', 'Severians', 'Skirii',
  'Slavs', 'Suom', 'Suomi', 'Sámi', 'Veps', 'West Getaes',
  // Peoples of Asia
  'Ainu', 'Ainus', 'Austronesians', 'Burmese', 'Chukchi', 'Dravidians', 'Enets', 'Itelmen', 'Jōmon', 'Khanty',
  'Komi', 'Koreans', 'Koryaks', 'Malay', 'Malays', 'Mon-Khmer', 'Nenets', 'Nganasan', 'Paleo-Koreans', 'Papu',
  'Papuan', 'Papuans', 'Siberians', 'Sinic', 'Thai', 'Tungus', 'Vedic Aryans', 'Yukagir',
  // Archaeological cultures and early humans
  'Afanasevo', 'Amuq D', 'Anasazi', 'Andronovo', 'Beaker', 'Chinchoros', 'Chorrera', 'Copena', 'Couture Complex',
  'Cycladic', 'Dimini', 'Dorset', 'Early combware', 'El Paraiso', 'Funnel-Beaker', 'Ghassul', 'Goodall Focus',
  'Homo erectus', 'Homo heidelbergensis', 'Kelteminar', 'Laurel complex', 'Levantine Corridor (Neolithic Farmers)',
  'Miller', 'Mogollon', 'Namazga', 'Naquada I', 'Narva', 'Neanderthal', 'Nemay', 'Paleo-Inuit', 'Point Peninsula',
  'Porter', 'Puebloans - Aztec Regional System', 'Puebloans - Chaco Regional System', 'Saugeen Complex',
  'Sintashta', 'Thule', 'Ubaid', 'Valdivia', 'Volga-Kamm', 'Wankarani', 'Únětice',
  // Peoples of the Americas on the older maps
  'Aaniiih', 'Abnaki', 'Acaxea', 'Alabama', 'Algonquin', 'Apache', 'Arapaho', 'Arawaks', 'Arikara', 'Assiniboin',
  'Atakapa', 'Athabascan', 'Athabaskan', 'Bella', 'Beothuk', 'Biloxi', 'Blackfoot', 'Boethuk', 'Cahitas', 'Cahulia',
  'Catawba', 'Caxcane', 'Cayuse', 'Chatot', 'Cheyenne', 'Chickasaw', 'Chiricahua', 'Chisos', 'Choctaw', 'Chtimacha',
  'Chumash', 'Ciboney', 'Coahuiltec', 'Cochimí', 'Comanche', 'Conoy', 'Coqs', 'Costanoan', 'Cree', 'Crow', 'Cusabo',
  'Delaware', 'Erie', 'Eyaq', 'Flathead', 'Fox', 'Gros Ventre', 'Guachichiles', 'Guachimis',
  'Guamar / Pecchichitane', 'Guanahatabeyes', 'Havasupai', 'Hitchiti', 'Hopi', 'Hopie', 'Houma', 'Illinois', 'Innu',
  'Inupiaq', 'Iowa', 'Irritilas', 'Janabres', 'Jicarilla', 'Kalapuya', 'Kalinago', 'Kalispel', 'Kamia', 'Kansa',
  'Karankawa', 'Kawahsu', 'Kijkitat', 'Kiowa', 'Knucati', "Kwakwaka'wakw", 'Lagunero', 'Lipan', 'Luiseno',
  'Mahican', 'Maiou', 'Mandan', 'Mapuche', 'Maratines', 'Massachusett', 'Menomini', 'Mescalero', "Mi'kma'ki",
  'Miami', 'Missouri', 'Miwok', 'Modoc', 'Montagnais Innu', 'Montana', 'Naniaho', 'Naskapi Innu', 'Navaho',
  'Navajo', 'Nez Perce', 'Ninticoy', 'Northern Paiute', 'Obiwa', 'Omaha', 'Osage', 'Oto', 'Otomies', 'Papago',
  'Patwin', 'Pawnee', 'Pennacook', 'Pewa', 'Pima', 'Pisones', 'Pocumtuk', 'Pomo', 'Ponca', 'Potawatomi', 'Quapaw',
  'Riro', 'Sahtu', 'Santee', 'Saunan', 'Serano', 'Shawnee', 'Shoshoni', 'Shuar', 'Southern Paiute', 'Spokane',
  'Suspiaq', 'Susquehanna', "T'atsaot'ine", 'Tamalipueca', 'Tancalba', 'Tano', 'Tecuexe', 'Tenimo', 'Tepehuane',
  'Teton', 'Thompson', 'Timucua', 'Tlinoit', 'Toboso', 'Tonkawa', 'Tunica', 'Tupis', 'Tutelo', 'Umatilla', 'Ute',
  'Walapai', 'Wappynger', 'Wichita', 'Winebago', 'Xecora', 'Yakima', 'Yankontai', 'Yankton', 'Yavapai', 'Yokuts',
  'Yuchi', 'Yuma', "Yup'ik & Cup'ik", 'Zacatecs', 'Zuni',
  // Aboriginal peoples of Australia (1600-1877 snapshots)
  'Agwarmin', 'Alawa', 'Alyawarre', 'Amangu', 'Amarak', 'Andegerebenha', 'Andyamathanha', 'Anggamudi', 'Anguthimri',
  'Anmatyerre', 'Antakarinja', 'Arabana', 'Arrernte', 'Awabakal', 'Awngthim', 'Badimaya', 'Badtjala', 'Bakanh',
  'Ballardong', 'Bandjigali', 'Banggarla', 'Banjima', 'Baraba Baraba', 'Baradha', 'Bardi', 'Barindji', 'Barkindji',
  'Barna', 'Barranbinya', 'Barundji', 'Barunggam', 'Bayali', 'Bibbulman', 'Bidjara', 'Bidwell', 'Bigambul',
  'Bilinara', 'Binbinga', 'Bindjali', 'Biri', 'Biripi', 'Birria', 'Boonwurrung', 'Buandig', 'Budjari', 'Bukurnidja',
  'Bularnu', 'Bundjalung', 'Burarra', 'Dadi Dadi', 'Dainggatti', 'Dangbon', 'Danggali', 'Darkinung', 'Darumbal',
  'Dharawala', 'Dharug', 'Dhirari', 'Dieri', 'Dja Dja Wurrung', 'Djabuganjdji', 'Djabwurung', 'Djargurdwurung',
  'Djirbalngan', 'Doolboong/Miriwoong', 'Dyungungoo (Gubbi Gubbi)', 'Eora', 'Gabalbara', 'Gadubanud', 'Gagudju',
  'Gamberre', 'Gananggalinda', 'Ganggalida', 'Gangulu', 'Garawa', 'Garingbal', 'Gayiri', 'Geawegal', 'Giraiwurung',
  'Giya', 'Gooniyandi', 'Goreng', 'Gugu-Badhun', 'Gulidjan', 'Gumbainggir', 'Gunbalang', 'Gunditjmara',
  'Gundungurra', 'Gungabula', 'Gunggari', 'Gungurugoni', 'Gunibidji', 'Gunindiri', 'Gunu', 'Gunwinggu',
  'Gureng Gureng', 'Gurindji', 'Guringai', 'Guugu-Yimidhirr', 'Guwa', 'Guwinmal', 'Iningai', 'Iwaidja',
  'Jabirrjabirr', 'Jaburrara', 'Jaitmatang', 'Jaminjung', 'Jardwadjali', 'Jaru', 'Jawoyn', 'Jingili', 'Jiwarli',
  'Jukun', 'Jurruru', 'Kaantju', 'Kadjerong', 'Kalaako/Malpa', 'Kalaamaya', 'Kalkadoon', 'Kamilaroi', 'Kaniyang',
  'Karajarri', 'Karangpurru', 'Karangura', 'Karenggapa', 'Kariyarra', 'Karuwali', 'Kaurna Pangkarra', 'Kaytej',
  'Kija', 'Kokatha', 'Koknar', 'Koko-bera', 'Kokomini', 'Kokowarra', 'Konbudj', 'Kooma', 'Kukatj', 'Kukatja',
  'Kuku-yalanji', 'Kullilla', 'Kundjey’mi', 'Kungarakany', 'Kunja', 'Kunjen', 'Kureinji', 'Kurnai', 'Kurrama',
  'Kurtjar', 'Kuthant', 'Kuuku-yani', 'Kuuku-ya’u', 'Kuungkari', 'Kuwarra', 'Kuwema', 'Kuyani', 'Kwini', 'Lamalama',
  'Larrakia', 'Latje Latje', 'Limilngan', 'Luritja', 'Luthigh', 'Madi Madi', 'Maiawali', 'Malak malak', 'Malkana',
  'Malyangaba', 'Mandandanji', 'Mandjindja', 'Mangala', 'Mangarayi', 'Mara', 'Maranunggu', 'Mardu', 'Margany',
  'Marramaninjsji', 'Marringarr', 'Marrithiyel', 'Martuthunira', 'Maung', 'Maya', 'Mayi-Kulan', 'Mayi-Kutuna',
  'Mayi-Thakurti', 'Mayi-Yapi', 'Mbabaram', 'Mbara', 'Mbeiwum', 'Mbukarla', 'Meru', 'Minang', 'Mingin', 'Mirning',
  'Mithaka', 'Miwa', 'Miyan', 'Mpalitjanh', 'Mudburra', 'Murrinh-patha', 'Muruwari', 'Mutumui', 'Nakako', 'Nakara',
  'Nana', 'Narangga', 'Nari Nari', 'Nawu', 'Ngaanyatjarra', 'Ngadjuri', 'Ngalakan', 'Ngalawangka', 'Ngalea',
  'Ngaliwuru', 'Ngalkbun', 'Ngambri', 'Ngamini', 'Ngandi', 'Ngandji', 'Nganyaywana', 'Ngan’gikurunggurr',
  'Ngan’giwumirri', 'Ngarabal', 'Ngargad', 'Ngarigo', 'Ngarinman', 'Ngarinyin', 'Ngarla', 'Ngarluma',
  'Ngarrindjeri', 'Ngarti', 'Ngatatjara', 'Ngatjumay', 'Ngawun', 'Ngombur', 'Nguburinji', 'Ngumbarl', 'Ngunawal',
  'Nguri', 'Ngurraiillam', 'Nhanta', 'Nhuwala', 'Nimanburu', 'Nukunu', 'Nungali', 'Nunggubuyu', 'Nyaki-nyaki',
  'Nyamal', 'Nyanganyatjara', 'Nyangumarda', 'Nyawaygi', 'Nyikina', 'Nyul Nyul', 'Palyku', 'Payungu', 'Peramangk',
  'Pinikura', 'Pinjarup', 'Pintupi', 'Pirlatapa', 'Pitjantjatjara', 'Pitta-Pitta', 'Punuba', 'Purduna', 'Rembarnga',
  'Takalak', 'Taungurung', 'Teppathiggi', 'Thaayorre', 'Thalanyji', 'Tharawal', 'Tharrgari', 'Thiin',
  'Thul Garrie Waja (Bindal)', 'Tjalkanti', 'Tjerratj', 'Tjungundji', 'Tjupany', 'Turrbal', 'Umbindhamu', 'Umida',
  'Umpila', 'Unggarangi', 'Unggumi', 'Uutaalnganu', 'Waanyi', 'Wadi Wadi', 'Wadigali', 'Wadjigu', 'Wagiman',
  'Wailwan', 'Wajuk', 'Waka Waka', 'Wakabunga', 'Wakaya', 'Walangama', 'Walmatjarri', 'Wambaya', 'Wandjiwalgu',
  'Wangan', 'Wangkamana', 'Wangkangurru', 'Wangkathaa', 'Wangkumara', 'Wardaman', 'Wardandi', 'Wargamaygan',
  'Warlmanpa', 'Warlpiri', 'Warluwarra', 'Warray', 'Warriyangga', 'Warumungu', 'Warwa', 'Wathaurong', 'Watjarri',
  'Waveroo', 'Wawula', 'Wemba Wemba', 'Wergaia', 'Wiilman', 'Wik', 'Wiljali', 'Winda Winda', 'Wiradjuri', 'Wirangu',
  'Wongaibon', 'Wonnarua', 'Woolna', 'Worimi', 'Worla', 'Worora', 'Wudjari', 'Wulgurukaba', 'Wuli-wuli', 'Wunambul',
  'Wuningangk', 'Wunumara', 'Wurundjeri', 'Wuthathi', 'Yadhaigana', 'Yagalingu', 'Yalarrnga', 'Yambina', 'Yanda',
  'Yandruwandha', 'Yanga', 'Yangga', 'Yangman', 'Yankuntjatjara', 'Yanyuwa', 'Yarluyandi', 'Yawarawarka', 'Yawuru',
  'Yidinjdji', 'Yiiji', 'Yilba', 'Yiman', 'Yindjibarndi', 'Yinggarda', 'Yinhawangka', 'Yinwum', 'Yir Yoront',
  'Yirandali', 'Yitha Yitha', 'Yolngu', 'Yorta Yorta', 'Yuat', 'Yugambeh', 'Yuggera', 'Yuin', 'Yulparitja',
  'Yupangathi', 'Yuru', 'Yuwi',
  // Native nations of the Americas (1492 and 1497 snapshots)
  'Aymara', // why: Aymara peoples (1492); Aymara kingdoms is a separate entry
  "Ben 'Zaa/Binnizá/Mén Diiste/Bene Xhon (Zapoteco)", // why: Zapotec peoples (1492); Zapotec Empire is a separate state entry
  'Boriken Taino', // why: Taíno chiefdoms of Puerto Rico, no one state
  'Chankas', // why: the Chanka confederation (1492), conquered by the Inca
  'Charka', // why: a Charka people (1492) under the Inca
  'Killaka Asanajaqi', // why: a Killaka people (1492) under the Inca
  'Kolla', // why: a Colla people (1492) under the Inca
  'Maya Yucateco', // why: the Yucatec Maya (1492), many small states
  'Pakajaqi', // why: the Pacajes (1492) under the Inca
  'Qhara Qhara', // why: a Charka people (1492) under the Inca
  'Quechua', // why: Quechua peoples (1492)
  'Totonac', // why: Totonac towns (1492) under Aztec tribute
  'Totonaco', // why: Totonac towns (1492) under Aztec tribute
  'Werowocomoco', // why: Powhatan's seat town, shown as its own area
  "'Amuwu", "A'i Cofán/Kofán", "A'uwe", 'Abenaki / Abénaquis', 'Abipones', 'Abitibiwinni Aki', 'Accomack',
  'Achagua', 'Achires', 'Acho Dene Koe', 'Achuar', 'Achumawi', 'Aché', 'Achí', 'Acjachemen (Juaneño)', 'Adena',
  'Ahantchuyuk', 'Ahtna Nenn’', 'Ahé (Kawahib)', 'Aikanã', 'Ais', 'Akaitcho', 'Akawaio/Akawayo',
  "Akimel O'odham (Upper Pima)", 'Akokisa', 'Akwê', 'Alazapas', 'Alutiiq (Sugpiaq)', 'Amahuaca', 'Ambaló', 'Amboca',
  'Amorúa', 'Anambé', 'Andoa', 'Angaité', 'Anishinabewaki ᐊᓂᔑᓈᐯᐗᑭ', 'Apalachees', 'Aparai', 'Apiaká', 'Apinayé',
  'Appamattuck', 'Apsaalooké (Crow)', 'Apyãwa', 'Arabela', 'Araona', 'Arara of Volta Grande', 'Arikapú',
  'Arosaguntacook', 'Arrohatec', 'Aruá', 'Aseniwuche Winewak (Rocky Mountain)', 'Ashaninka', 'Asheninka',
  'Assiniboine', 'Atakapa Ishak Chawasha', 'Atakapa-Ishak', 'Atfalati', 'Atikum-Umã', 'Atsugewi',
  'Attiwonderonk (Neutral)', 'Aucocisco', 'Awaeté', 'Awaeté (Asurini of the Xingu)', 'Awajún', 'Awaswas', 'Awytyza',
  'Awá', 'Ayahuacas', 'Ayoreo', "Ayuukjä'äy (Mixe)", 'Añuu', 'Aónikenk (Tehuelche)', 'Banawá', 'Barasano/Panenoá',
  'Baré', 'Barí', "Batsil Winik' Otik (Tzotzil)", 'Baure', 'Beaver', 'Beaver Lake Cree', 'Betoy', 'Bia Mbyá',
  'Bidai', 'Big Stone Cree', 'Bodéwadmiakiwen (Potawatomi)', 'Boe', 'Bohanes', 'Bora', 'Bostos', 'Bribri',
  'Brothertown', 'Brunka', 'Buglé and Ngäbé', 'Bïde', 'Cabiyari/Kawiyarí', 'Cahita', 'Cahto', 'Cahuilla',
  'Caldwell', 'Calicuas', 'Calvas', 'Canela Apanyekrá', 'Canela Ramkokamekrá', 'Canichana', 'Cape Fear',
  'Carcross/Tagish First Nation (BC)', 'Carcross/Tagish First Nation (Yukon)', 'Cascades', 'Caxas', 'Caxcan',
  'Cayubaba', 'Cayuse, Umatilla and Walla Walla', 'Central Pomo', "Ch'orti'", 'Chachi', 'Chafan',
  'Chahta Yakni (Choctaw)', 'ChalAt’i’lo t’sikAti (Chalat’)', 'Chalon', 'Chamicuro', 'Champagne & Aishihik',
  'Chango', 'Chaná', 'Chané', 'Chaparra', 'Chapra', 'Charrúa', 'Chehalis', 'Chelamela', 'Chelan', 'Chemapho',
  'Chepenefa', 'Cheraw', 'Cheroenhaka (Nottoway)', 'Cherokee (Oklahoma)', 'Chesapeake',
  'Cheyenne-Arapaho (Oklahoma)', 'Chiapaneco', 'Chibuleo', 'Chichas', 'Chickahominy', 'Chickasaw (Oklahoma)',
  'Chicora', 'Chikashsha Yaki (Chickasaw)', 'Chilula', 'Chimacum', 'Chimariko (territory)',
  'Chinantla (Tsa ju jmí’)', 'Chinook', 'Chiquitano', 'Chiricahua Apache', 'Chiso', 'Chit-dee-ni (Chetco)',
  'Chitimacha', 'Chitonahua/Murunahua', 'Chochenyo', 'Choctaw (Oklahoma)', 'Chono', 'Chontal de Guerrero – Tuxteco',
  'Chopcca', 'Chorotega', 'Chowanoke', 'Chukchansi', 'Ciguayo', 'Clackamas', 'Clatskanie', 'Clatsop',
  'Coahuiltecan', 'Coast Salish', 'Coast Yuki', 'Coca', 'Coharie', 'Colville', 'Comca’ac (Seri)',
  'Confederated Villages of Lisjan', 'Congaree', 'Coos, Lower Umpqua, Siuslaw', 'Copuces', 'Coquille', 'Coree',
  'Cow Creek Umpqua', 'Cowlitz', 'Coyutecos (Nahua)', 'Croatan', 'Cuica', 'Cuicuilco', 'Cuitlatec', 'Cupeño',
  'Cuttatawomen', 'Dakeł Keyoh (ᑕᗸᒡ ᗲᘏᑋ)', 'Dau Nom Wintu', 'Dau Pom Wintu', 'Da’naxda’xw Awaetlatla',
  "Deg Xit'an Ngan' (Deg Xit'an)", 'Dehcho Dene', "Dena'ina Ełnena", "Dene Tha'", 'Denendeh (Dënësųłinë́ Nëné)',
  'Deni', 'Diaguita', 'Diné Bikéyah', 'Ditidaht', 'Djeoromitxí', 'Doeg', 'Dokapuara (Tuyuca)', 'Duwamish',
  "Dyo'xaiya-o-Ivo'tsa (Okaina)", 'Dâw', 'Dënéndeh', "E'ñepá", 'Eastern Mono/Monache', 'Eastern Nehântick',
  'Eastern Pomo', 'Eastern Shawnee (Oklahoma)', 'Eastern Shoshone', 'Ecuana', 'Eduria (Taiwano)', 'Eeyou Istchee',
  'El Pom Wintu', 'Emberá', 'Emberá Chamí', 'Emberá Dobidá', 'Emberá Katío/Eyabida', 'Emberá/Eperara/Épera',
  'Enawenê-nawê', 'Enenlhet-Toba', 'Enlhet', 'Enlhet-Enenlhet', 'Eno', 'Entiat', 'Envuga (Kawahib)', 'Enxet',
  'Eperara Siapidara', "Esketemculeucw (Esk'etemc)", 'Esse ejja', 'Esselen', 'Eyak', 'Fernandeño Tataviam',
  'Féénemɨnaa', 'Garrochambas', 'Garífuna', 'Gitanyow Lax’yip', 'Gitga’at', 'Gitga’at Lax Yuup', 'Gitxaała',
  'Gitx̱san Lax̱yip', 'Goshute', 'Graton Rancheria', 'Guacata', 'Guachichil', 'Guahibo/Hiwi', 'Guajajara',
  'Guamares', 'Guanaca', 'Guanahatabey', 'Guane', 'Guaná', 'Guarasugwe', 'Guarayo', 'Guarijío/Guarijó',
  'Guasaves/Tamazulas', 'Guató', 'Guaycura', 'Guenoa-Muinanes', 'Guna Yala', 'Guna of Madugandí',
  'Guna of Wargandí', 'Gunadule (Kuna-Tule)', 'Gwa’Sala-‘Nakwaxda’xw', "Gwich'in Nành",
  "Gwitch'in Settlement Region", 'Günün a atük (Günün a küna)', 'Ha Shuta Enima (Mazateco)',
  'Hach Winik (Lacandon)', 'Haida Gwaii', 'Halalt', 'Halíti', 'Hammonassets', 'Hanis Coos', 'Harakbut', 'Hatteras',
  'Havasu Baaja (Havasupai)', 'Heiltsuk', 'Henîa-Kamiare', 'Hesquiaht', 'Hi Ui (Pame/Chichimeco Jonaz)',
  "Hia-Ced O'odham", 'Hiaitsiihi', 'Hixkaryana', 'Ho-de-no-sau-nee-ga (Haudenosaunee)', 'Hohokam', 'Holikachuk',
  'Homalco', 'Hoocąk (Ho-Chunk)', 'Hoopa', 'Hoopa (Reservation)', 'Hopewell', 'Hopitutskwa', 'Hoti', 'Hualapai',
  'Huancas', 'Huarpe', 'Huasteco/Teenek', 'Huaylas', 'Huetar', 'Hul Kuhk’u', "Hul'qumi'num Treaty Group",
  'Huni Kuin', 'Hunkpapa', 'Hupacasath', "Hupd'äh", 'Huu-ay-aht', 'Hän', 'Hñähñu (Otomí)', "I'târap",
  'Ijku (Arhuaco)', 'Ikitu', 'Ikolen', 'Ikoots/Kunajts/Ikoojts (Huave)', 'Ikpeng', 'In-SHUCK-ch', 'Ineseño', 'Inga',
  'Inikana/Kukama Kukamiria/Kokama', 'Inkal Awá', 'Inuit', 'Inupiat', 'Inuvialuit', 'Iogys', 'Iowa (Oklahoma)',
  'Irritilas/Lagunero', 'Ishir Tomárãho', 'Ishir Ybytoso', 'Iskonawa',
  'Isle de Jean Charles Biloxi-Chitimacha-Choctaw', 'Itazipco', 'Itonama', 'Ixil', 'Iñapari', 'Jamamadi', 'Janos',
  'Jaqaru', 'Jarawara', 'Jeaga', 'Jicarilla Apache', 'Jiwere', 'Jococobas', 'Juhup-Yuju/Yuhupdëh', 'Julimes',
  'Juma (Kawahib)', 'Jumanos', 'Jupaú (Kawahib)', "Ka'apor", 'Ka:’yu:’k’t’h’/Che:k’tles7et’h’',
  'Kacha Edze (Urarina)', 'Kadiwéu', 'Kaiabi', 'Kaimbé', 'Kaingang', 'Kakataibo', 'Kakinte', 'Kalapalo',
  'Kalina/Kariña', 'Kalinago (Island Carib)', 'Kallawaya', 'Kamaiurá', 'Kambeba/Omagua', 'Kamejeya (Yukuna)',
  'Kamëntsá', 'Kanas', 'Kandozi', 'Kankuamo', 'Kantaruré', 'Kapanawa', 'Karajá do Norte', 'Karanka', 'Karanki',
  'Karapana/Muteamasa', 'Karijona', 'Karkin', 'Karuk', 'Kashaya', 'Kashtik ', 'Kaska Dena Kayeh', 'Kaskaskia',
  'Kathlamet', 'Katukina', "Kauwets'a:ka", 'Kaw (Oklahoma)', 'Kawahib (Jiahui)', 'Kawahib (Parintintin)',
  'Kawahib (Tenharim)', 'Kawaiisu', 'Kawashkar', 'Kaxarari', 'Kaxixó', 'Kayambi', 'Kañari', 'Kecoughtan',
  'Kelly Lake Metis Settlement Society', 'Ket Chonhab’ Kob’a (Chuj)', 'Keyauwee', 'KiKiallus', 'Kichwa',
  'Kichwa (Amazónico)', 'Kichwa Lamista', 'Kichwa Santarrosino', 'Kichwa del Río Napo', 'Kichwa del Río Pastaza',
  'Kichwa del Río Tigre', 'Kickapoo (Oklahoma)', 'Kiikaapoi (Kickapoo)', 'Kiliwa', 'Kinja',
  'Kiowa-Comanche-Apache (Oklahoma)', 'Kiriri', 'Kisapincha', 'Kiskiack', 'Kisêdjê', 'Kitanemuk',
  "Kitasoo/Xai'xais", 'Kitselas', 'Kitsumkalum', 'Kitsé Cha’tnio (Chatino)', 'Kitu Kara', 'Kizh',
  "Kl'bal Pom Wintu", 'Klahoose', 'Klamath', 'Kluane', 'Koasati (Coushatta)', 'Kogui/Kaggabba',
  "Kojomk'awi (Konkow)", 'Kolla-Atacameño', 'Konnaack', 'Konomihu', 'Korubo', 'Koyukon', 'Krenak', 'Krenyê',
  'Kriol', 'Krĩcatijê', 'Ktunaxa ɁamakɁis', 'Kubéwa/Cubeo', 'Kulina Pano', 'Kumeyaay', 'Kuruaya', 'Kurâ', 'Kusso',
  'Kuuvuan KaNianiq', 'Kuyam', 'Kwakwaka’wakw', 'Kwanlin Dün', 'Kwantlen', 'Kwazá', 'Kwikwetlem', 'K’asho Got’ine',
  'K’áálǫ Got’ine', 'K’ómoks', 'Laklanõ', 'Lassik', 'Leco', 'Lemhi-Shoshone', 'Lenca', 'Lhaq’temish (Lummi)',
  "Lheidli T'enneh", 'Lickanantay', "Lil'wat", 'Lingít Aaní (Tlingit)', 'Lipi', 'Lokono (Arawak)', 'Lower Chinook',
  'Lower Tohono O’odham (Lower Pima)', 'Luckiamute', 'Lule', 'Lumbee', 'Lumnanas', 'Lənape Haki-nk (Lenni-Lenape)',
  'Macorix', 'Macuxi', 'Madija', 'Magüta/Ticuna', 'Maijuna', 'Makah', 'Makurap', 'Maká', 'Malacatos', 'Malécu',
  'Manahoac', 'Mandan, Hidatsa, and Arikara', 'Manoki', 'Manteño-Huancavilca', 'Marinahua', 'Marubo', 'Mashco Piro',
  'Massa-adchu-es-et (Massachusett)', 'Massacoes', 'Massawomeck', 'Matagalpa/Cacaopera', 'Matawai', 'Matecumbe',
  'Matetamãe/Cinta Larga', 'Matlatzinco/Tlahuica/Ocuiltec', 'Matlatzinco/matlatzinteca', 'Matses (Matis)',
  'Matsigenka', 'Matsés (Mayoruna)', 'Mattamuskeet', 'Mattaponi', 'Mattole', 'Maxakalí', 'Mayaimi', 'Mayangna',
  'Mazahua', 'Mbya', 'Mdewakanton', 'Me-Wuk (Bay Miwok)', 'Me-Wuk (Central Sierra Miwok)', 'Me-Wuk (Coast Miwok)',
  'Me-Wuk (Lake Miwok)', 'Me-Wuk (Northern Sierra Miwok)', 'Me-Wuk (Southern Sierra Miwok)', 'Mebêngôkre (Kayapó)',
  'Mechoopda', 'Meherrin', 'Mehin', 'Mehinako', 'Menominee', 'Mescalero Apache', 'Methow', 'Mexicanero (Nahuas)',
  'Meškwahki·aša·hina (Fox)', "Me̱'pha̱a̱ (Tlapaneco)", 'Miami (Oklahoma)', 'Miccosukee', 'Michif Piyii (Métis)',
  'Micqanaqa’n', 'Miluk Coos', 'Miranha', 'Misak', 'Miskito', 'Mississauga',
  'Mississaugas of the Credit First Nation', 'Miwkoʔ Waaliʔ', 'Mnicoujou', 'Mochó', 'Modoc (Oklahoma)',
  'Mohawk (Kalapuya)', 'Mohegan', 'Mohican', 'Mojeño', 'Mokaná', 'Molalla', 'Monacan', 'Moneton', 'Monqui',
  'Moose Cree', 'Mopan', 'Moqoit', 'Moratok', 'Moraughtacund', 'Moregena', 'Moses/Columbia', 'Mosetén',
  'Mount Tabor Indian Community', 'Mountain Maidu', 'Mountain Métis', 'Movima', 'Muckleshoot',
  'Muina Murui / Murui-Muinanɨ', 'Multnomah', 'Mundurukânia (Wuy jugu)', 'Muniche', 'Munsee Lenape',
  'Muscogee (Oklahoma)', "Musgamagw Dzawada'enuxw", 'Muteamasa (Karapanã)', 'Muwekma', 'Mvskoke (Muscogee / Creek)',
  'Myaamia', 'Mánekenk/Haush', 'NWT Métis Nation', 'Na-cho Nyak Dun', 'Nacotchtank (Anacostan)', "Nadleh Whut'en",
  'Nadöb', 'Nahua', 'Nahua ( Morelos, Puebla, Tlaxcala, Veracruz, Hidalgo, San Luis Potosi)', 'Nahua (Guerrero)',
  'Nahua (Mexico)', 'Nahua (Michoacan)', 'Nahuas', 'Nambikwara', 'Nandtaughtacund', 'Nanrantsouak', 'Nansemond',
  'Nanti', 'Narragansett', 'Nasa', 'Natabuela', 'Natchitoches', 'Nauset', 'Nawa', 'Ndee/Nnēē: (Western Apache)',
  'Ndé Kónitsąąíí Gokíyaa (Lipan Apache)', 'Nehalem', 'Nentego (Nanticoke)', 'Nespelem', 'Nestucca', 'Neusiok',
  'New River Shasta', 'Newe (Western Shoshone)', 'Ngi-iva (Popoloca)', 'Nicarao/Nahoa',
  'Niitsítpiis-stahkoii ᖹᐟᒧᐧᐨᑯᐧ ᓴᐦᖾᐟ (Blackfoot / Niitsítapi ᖹᐟᒧᐧᒣᑯ)', 'Nimiipuu (Nez Perce)', 'Nipmuc', 'Nisenan',
  "Nisg̱a'a", 'Nisqually', 'Nitaskinan (Atikamekw / Nehirowisi Aski)', 'Nitassinan (Innu)', 'Nivaclé', 'Niúachi',
  "No'iria", 'Nom Sus Wintu', 'Nom Ti Pom Wintu', 'Nomatsigenga', 'Nomlaki', 'Nongatl', 'Nonuya',
  'Nor Rel Muk Wintu', 'Northeastern Pomo', 'Northern Pomo', 'Northern Yuki', 'Nukini', 'Numu (Northern Paiute)',
  'Nunatsiavut', 'NunatuKavut', 'Nunavik', 'Nuwhaha', 'Nuwuvi (Southern Paiute)', 'Nuxalk', "Nuxwsa'7aq (Nooksack)",
  'Nyvukagmit (Naukan)', 'Náayerite (Cora)', 'Núu-agha-tʉvʉ-pʉ̱ (Ute)', 'Nükak Makü', 'Nüwüwü (Chemehuevi)',
  "Nłeʔkepmx Tmíxʷ (Nlaka'pamux)", 'Nʉmʉnʉʉ (Comanche)', "O'odham Jeweḍ", 'O-ga-xpa Ma-zhoⁿ (O-ga-xpa)', 'Obispeño',
  'Occaneechi', 'Occohannock', 'Ocloya', 'Odawa', 'Ofaié', 'Oglala', 'Ohlone', 'Okanagan', 'Okwanuchu', 'Omaguaca',
  'Omàmìwininìwag (Algonquin)', 'Onawmanient', 'Oohenumpa', 'Opelousas', 'Opiscopank', 'Oro Win/Oro Towati’',
  'Osage (Oklahoma)', 'Otavalo', 'Otoe-Missouri (Oklahoma)', 'Otoe-Missouria (Oklahoma)', 'Ottawa (Oklahoma)',
  'Očhéthi Šakówiŋ', 'O’ de püt/Angpøn (Zoque)', 'Pacahuara', 'Pacamoro', 'Pacaxes', 'Pacheedaht',
  "Paipai (Akwa'ala)", 'Palouse', 'Paltas', 'Pamlico (Pomouik)', 'Pamoari', 'Pamunkey', 'Panará', 'Pankararu',
  'Pankará', 'Panzaleo', 'Parikwene', 'Parkatejê', 'Pascua Yaqui', 'Paspahegh', 'Passamaquoddy', 'Pasto',
  'Patamona/Ingarikó', 'Patawomeck', 'Pataxó', 'Pataxó Hã-Hã-Hãe', 'Paugussett', 'Pawnee (Oklahoma)', 'Pawtucket',
  'Payómkawichum (Luiseño)', 'Pech', 'Pee Dee', 'Pemón', 'Penobscot', 'Pentucket', 'Peoria', 'Peoria (Oklahoma)',
  'Pequawket', 'Pequonnock', 'Pequot', 'Pericú', 'Perquimans', 'Pescado', 'Petun', 'Piipaash (Maricopa)', 'Pijao',
  "Pilagal'ek", 'Pipa Aha Macav (Mojave)', 'Pisamira', 'Piscataway', 'Pissaseck', 'Pit River', 'Plains Miwok',
  'Pocomoke', 'Pocumtuc', 'Podunks', 'Pokanoket', 'Ponca (Oklahoma)', 'Popeloutchom (Amah Mutsun)',
  'Popoluca (mixe-zoque)', "Popti'", 'Popũkare', 'Poqomam', 'Poqomchi’', 'Poquonook',
  'Potawatomi-Shawnee (Oklahoma)', 'Poteskeet', 'Pueblos', 'Puinave', 'Purehno', 'Puri', 'Puruborá', 'Puruwá',
  'Puyallup', 'Puyanawa', 'Pykopcatejê', 'Pâri (Pawnee)', "Q'anjob'al", "Q'eqchi'", "Q'ero", 'Qayqayt', 'Qom',
  'Quatsino', 'Quechan (Kwatsáan)', 'Queets', 'Quileute', 'Quillacinga', 'Quinault', 'Quinnipiac',
  'Quiyoughcohannock', 'Quuiich (Lower Umpqua)', "Quw'utsun", "Qwû'lh-hwai-pûm (Klickitat)", 'Rama', 'Ramaytush',
  'Rankülche', 'Rappahannock', 'Rarámuri (Tarahumara-Guarijio)', 'Rayados (Borrados)',
  'Resighini Rancheria (Yurok)', 'Resígaro', 'Rikbaktsá', 'Roanoke', 'Rumsen', 'Runixa Ngiigua (Chocho)',
  "S'Klallam", 'Sac and Fox (Oklahoma)', 'Sacapultec', 'Sahtu Dene and Metis', 'Sahtú Got’ine', 'Sakurabiat',
  'Salasaka', 'Salinan', 'Salish Kootenai (Flathead)', 'Salmon River', 'Saluda', 'Samish', 'San Carlos Apache',
  'San Poil', 'Sana', 'Sanapaná', 'Sanavirones', 'Santiam', 'Sapara', 'Sappony', 'Saraguro', 'Sataré-Mawé',
  'Sauk Suiattle', 'Sauk and Meskwaki', 'Saura', 'Schitsu’umsh (Coeur d’Alene)', 'Secotan',
  "Secwepemcúl'ecw (Secwépemc)", 'Sekakawon', "Selk'nam", 'Selkirk', 'Semiahmoo', 'Seminole', 'Seminole (Oklahoma)',
  'Seneca-Cayuga (Oklahoma)', 'Sewee', 'Shakori', 'Shanenawa', 'Sharanahua', 'Shasta', 'Shawanaua',
  'Shawandasse Tula (Shawanwaki/Shawnee)', 'Shawi', 'Shigom', 'Shipibo-Konibo', 'Shita Got’ine', 'Shiwiar',
  'Shiwilu', 'Shiwinna (Zuni)', 'Shmuwich (Barbareño)', 'Shoalwater Bay', 'Shoshone-Bannock', 'Shuar-Wampis',
  'Shíshálh', 'Sicangu', 'Sicaog (Saukiog)', 'Siekopa’aiInte/Aido-Pãi (Secoya)', 'Siginygmit (Sireniki) Yupik',
  'Sihapsa', 'Siletz', 'Sinkyone', 'Siria-masã (Siriano)', 'Sirionó', 'Sisseton', 'Sissipahaw', 'Siuslaw',
  'Sivuqaq (St. Lawrence Island) Yupik', 'Skagit', 'Skaruhreh/Tuscarora (North Carolina)', 'Skilloot',
  'Skwxwú7mesh-ulh Temíx̱w (Squamish)', 'Skykomish', 'Slijuala Xanuc (Chontal)', 'Snohomish', 'Snuneymuxw',
  "So'to (Yekuana)", 'Sobaipuri', "Somi Se'k (Esto’k Gna)", 'Southeastern Pomo', 'Southern Pomo', 'Squaxin',
  'Steilacoom', "Stellat'en", 'Stillaguamish', 'Stoney', 'Sturgeon Lake Cree', "Stz'uminus",
  "St̓át̓imc Tmicw (St'at'imc)", 'Subtiaba', 'Sugaree', 'Sumas', 'Suquamish', 'Sura', 'Surui Paiter', 'Suruwaha',
  'Susquehannock', 'Swinomish', 'Syilx tmixʷ (Okanagan)', 'S’atsoyaha (Yuchi)', 'S’ólh Téméxw (Stó:lō)',
  "Ta'an Kwäch'än", 'Tacana', 'Tagish', 'Tagé Cho Hudän (Little Salmon/Carmacks)', 'Tahues', 'Takelma', 'Takla',
  'Taku River Tlingit', 'Tama Dujo', 'Tamien Nation', 'Tampachoa (Mansos)', 'Tanacross', 'Tanana', 'Tanimuka',
  'Taos Pueblo', 'Tapachulteco (mixe-zoque)', 'Tapieté/Guaraní-Ñandeva', 'Tariana', 'Tastil', 'Tawahka', 'Tawakoni',
  'Tekohá (Guarani)', 'Tekohá (Paĩ Tavytera/Kaiowá)', 'Tekohá (Ñandeva - Avá Guaraní)', 'Tenetehara (Tembé)',
  'Tenino', 'Tepehua', 'Tepehuán', 'Tequesta', 'Terena', 'Teslin Tlingit Council (BC)',
  'Teslin Tlingit Council (Yukon)', 'Tetlit Gwich’in', 'Te’mexw Treaty Association', 'Tigua', 'Tilian', 'Tillamook',
  'Timotes', 'Tinigua', 'Tjer-di/Teribe Broram', 'Toara', 'Toba-Lengua', 'Tobosos', 'Tocobaga', "Tohono O'odham",
  'Tojolwinik’otik (Tojolabal)', 'Tolowa Dee-ni’', 'Tolupan', 'Tomabela', 'Tongva', 'Tonkawa (Oklahoma)',
  'Tonokoté', 'Tontotuna (Totoró)', 'Toquaht', 'Toromona', 'Totorames', 'Trio/Wü tarëno', 'Trumai',
  'Tr’ondëk Hwëch’in', "Ts'msyen La̱xyuup (Tsimshian)", "Tsa'chila", 'Tsankupi', 'Tsase/Piapoco', 'Tseshaht',
  'Tse’khene', 'Tsimane’', 'Tsnungwe', "Tsuu T'ina", 'Tŝilhqot’in Nen', 'Ts’uubaa-asatx', 'Tulalip', 'Tumbalalá',
  'Tunxis', 'Tupari', 'Tupinambá', 'Tuscarora', 'Tututni', 'Tuxá', 'Twana/Skokomish',
  "Tzjon Non/ Tzo'tyio (Amuzgo)", 'Tübatulabal', 'Tāłtān Konelīne (Tahltan)', 'Tłı̨chǫ Ndè', "U'wa",
  'Uchucklesaht', 'Ucluelet', 'Ukarãngmã', 'Ulwas', 'Umoⁿhoⁿ (Omaha)', 'Umukomasã/Desana', 'Umurecoómajá (Tatuyo)',
  'Unangam Tanangin (Unangax̂ /Aleut)', 'Ungazigmit (Chaplino) Yupik', 'Upper Kuskokwim', 'Upper Tanana', 'Uru',
  'Uspantec', 'Utapinõmakãphõná', 'Uwottüja', 'Vacacocha', 'Vanyumé', 'Vilela', 'Vuntut Gwitchin',
  'Wabanaki (Dawnland Confederacy)', 'Waccamaw (Woccon)', 'Waco', 'Wahkiakum', 'Wahpekute', 'Wahpeton', 'Wailaki',
  'Waiwai', 'Wajuru', 'Wakuenai/Walimanai (Kuripako)', 'Walimanai (Baniwa)', 'Wallmapu (Mapuche)', 'Wanano/Kotiria',
  'Wanapum', 'Wangunks', 'Waorani', 'Wapishana/Wapixana', 'Wappinger', 'Wappo', 'Waranka', 'Warao', 'Warekena',
  'Wari', 'Wari’', 'Warraskoyack', 'Wasco and Wishram', 'Washtáge Moⁿzháⁿ (Kaw / Kansa)', 'Wateree', 'Waujá',
  'Waxhaw', 'Wayana', 'Waymaq', 'Wayúu', 'Waíkhana', 'Waípinõmakã (Bará)', 'Wašišiw Ɂítdeʔ (Washoe)', 'We Wai Kai',
  'We Wai Kum', 'Weenhayek', 'Weenhayek/Wichí', 'Wendake-Nionwentsïo', 'Wenrohronon', 'Western Mono/Monache',
  'Western Nehântick', 'Westo', "Wet'suwet'en Yintikh", 'Weyanock', 'Whilkut', 'White Mountain Apache',
  'White River-Kluane', 'WiYaPeMiAk (Weapemeoc-Yeopim)', 'Wichita-Caddo-Delaware (Oklahoma)', 'Wicocomico',
  'Willapa', 'Winefelly', 'Winik Atel (Tzeltal)', "Winikon bä lojon/Xk’ukwits/Ajlumob/Otulob (Ch'ol)",
  'Winnimem Wintu', 'Wintʰu• Po•m (Northern Wintu)', 'Winyah', 'Wisijsa', 'Wiwa', 'Wixárika (Huichol)', 'Wiyot',
  'Wolastoqiyik Wahsipekuk (Maliseet)', 'Woodland Cree', 'Wounaan', 'Wuikinuxv (Oweekeno)', 'Wyandot (Anderdon)',
  'Wyandotte (Oklahoma)', 'Wôpanâak (Wampanoag)', 'Xakriabá', 'Xawiƚƚ kwñchawaay (Cocopah)', 'Xetá', 'Xinca',
  'Xixime', 'Yagán', 'Yahooskin', 'Yakama', 'Yakina', 'Yamassee', 'Yamayeka (Yamaye)', 'Yamhill', 'Yaminawá',
  'Yana', 'Yanam (Ninam)', 'Yanesha', 'Yanktonai', 'Yanomami', 'Yaros', 'Yaruro/Pumé', 'Yavapaiv Apache',
  'Yawanawá', 'Yazne', 'Ye"pâ-masa', 'Yeba-masã', 'Yekooche', 'Yeopim', 'Yihamwo (Yagua)', 'Yine', 'Yjxa',
  'Yoeme (Yaqui)', 'Yoko T’aan (Chontal)', 'Yoli (Concho)', 'Yoncalla', 'Yoreme (Mayo)', 'Youghtanund', 'Yudjá',
  'Yuhaviatam/Maarenga’yam (Serrano)', 'Yukpa', 'Yup’ik/Cup’ik', 'Yuracaré', 'Yurok', 'Yurutí', 'Yurí', 'Zacateco ',
  'Zenú', 'ZioBain (Siona)', 'Zoró/Pangyjej', 'Zo’é', '[Gáuigú (Kiowa)', 'ditidaqiic̓aq disib̓aʔk (Ditidaht)',
  'kòréβahώ (korebaju/Koreguaje)', 'np̓əšqʷáw̓səxʷ (Wenatchi)', 'nuučaan̓uuɫɁatḥ nism̓a (Nuu-chah-nulth)',
  'oθaakiiwaki‧hina‧ki (Sauk)', 'pʌʌsíʌhʌ (Andoque/Paasiaja)', 'sc̓əwaθenaɁɬ təməxʷ (Tsawwassen)',
  'sdukʷalbixʷ (Snoqualmie)', 'snʕickstx tmxʷúlaʔxʷ (Sinixt)', 'sq̓əc̓iy̓aɁɬ təməxʷ (Katzie)',
  'səl̓ilwətaɁɬ təməxʷ (Tsleil-Waututh)', 'x̣àʼisla w̓áwís (Haisla)', 'Á,LEṈENEȻ ȽTE (W̱SÁNEĆ)', 'Ãwa',
  'Älsé (Alsea)', 'Épera', 'Ñuu Savi (Mixtecapan)', 'Ópata (Tegüima-Eudebe-Hoba)',
  'šxʷməθkʷəy̓əmaɁɬ təməxʷ (Musqueam)', 'ƛaʔuukʷiʔatḥ (Tla-o-qui-aht)', "ɬaʔamɩn gɩǰɛ (Tla'amin/Sliammon)",
  'ᏣᎳᎫᏪᏘᏱ Tsalaguwetiyi (Cherokee, East)', "ᒋᑦ ᐊᔅᒋᓄᐤ St'aschinuw (Naskapi)",
  'ᓀᐦᐃᔭᐤ ᐊᐢᑭᕀ Nêhiyaw-Askiy (Plains Cree)', '𐓏𐒰𐓓𐒰𐓓𐒷  𐒼𐓂𐓊𐒻  𐓆𐒻𐒿𐒷  𐓀𐒰^𐓓𐒰^(Osage)',
  // Other doubtful peoples
  'Akan', // why: Akan peoples before Asante; their small states are not named
  'Alamans', // why: Alamannic tribes before the duchy
  'Alans', // why: Alan nomads (100-1099); the late kingdom of Alania is not named
  'Apalachee', // why: an Apalachee chiefdom; its seat Anhaica is not named
  'Arameans', // why: Aramean peoples; their city-states are not named
  'Bega', // why: the Beja people (700-793)
  'Blemmyes', // why: nomads of the Eastern Desert; their kings were tribal chiefs
  'Caddo', // why: Caddo confederacies without one ruler
  'Cherokee', // why: the Cherokee towns before the Cherokee Nation
  'Cuman-Kipchak confederation', // why: Cuman and Kipchak tribes without one ruler
  'Danes', // why: the Danes (600-840) before a kingdom of Denmark
  'Dong-okjeo', // why: Okjeo, a tribal people of Korea
  'Dongye', // why: East Ye, a tribal people of Korea
  'Frisians', // why: the Frisian people; Magna Frisia is a separate state entry
  'Goths', // why: the Gothic people; Gothia and the Gothic kingdoms are separate entries
  'Greek Dark Ages', // why: a period without states in the data
  'Guanches', // why: Canary islanders; their menceyatos were chiefdoms
  'Heruli', // why: a Germanic people; their kingdom (c. 500) was short
  'Huns', // why: the Hunnic people; the Hunnic Empire is a separate ruler entry
  'Huron', // why: the Wendat confederacy without one ruler
  'Ibadites', // why: Ibadi communities of the Mzab, a religious group
  'Illyrians', // why: Illyrian peoples; their kingdoms are not named
  'Iron Age chieftainships', // why: chiefdoms without named rulers
  'Kushites', // why: Cushitic peoples of the Horn (700-793), not the kingdom of Kush
  'Lake Segozerskoye', // why: a Karelian people area named after the lake
  'Lake Vygozero', // why: a Karelian people area named after the lake
  'Leks', // why: Lezgin peoples of Dagestan
  'Mauri', // why: Moorish peoples (700-772), always under the Umayyad ruler in the data
  'Mixtecs', // why: Mixtec city-kingdoms (800-990); Mixtec Empire is a separate entry
  'Mongols', // why: Mongol tribes before Genghis Khan (1100-1192)
  'Muskogee', // why: the Creek towns; a loose confederacy without one ruler
  'Nayarit', // why: Cora peoples (1530-1648)
  'Oghuz', // why: Oghuz tribes after the Oghuz Yabgu state (1100-1192)
  'Ovimbundu', // why: the Ovimbundu people (1878-1913); Mbailundu is a separate state entry
  'Paracas', // why: the Paracas culture
  'Phrygians', // why: the people; Phrygia is a separate state entry
  'Sabines', // why: an Italic people
  'Sabini', // why: an Italic people
  'Saces', // why: Saka nomads; Indo-Scythians is a separate state entry
  'Shona', // why: Shona chiefdoms (1878-1913); the old Shona states had ended
  'Swedes', // why: the Swedes (400-793) before a kingdom of Sweden
  'Swedes and Goths', // why: the Swedes and Geats (800-840)
  'Taino', // why: Taíno chiefdoms (cacicazgos), no one state
  'Thrace', // why: Thracian peoples before the Odrysian kingdom
  'Tibetans', // why: the Tibetan peoples (-1499 to 1241); the Tibetan Empire is a separate entry
  'Viking settlements', // why: trading posts of Norse peoples, no state
  'Welsh', // why: the Welsh people; the Welsh kingdoms are separate entries
  'Xionites', // why: Iranian Huns before the Kidarite and Hephthalite states
  'Yayoi', // why: the Yayoi culture of Japan, before a state
  'Yuezhi', // why: Yuezhi nomads before the Kushan state
]);
