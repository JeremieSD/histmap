// Identity colours of the historical border areas (Plan I, spec 2.2, 5 and 5a): every area gets one colour
// by its `name` and `ruler`, the same in all years, as in strategy games (France blue in 1400 and 2024).
// The colour comes from, in order:
//  1. the lineage of the area's ruler (RULER_LINEAGE), so the parts of an empire share its colour;
//  2. the modern table (countries.js) entry of the ruler, when the ruler is not the area itself and the
//     entry is not disputed: a colony takes its ruler's colour ("Cuba (Spain)" -> Spain's yellow, Malawi
//     under the United Kingdom -> British red);
//  3. the lineage of the area's name (NAME_LINEAGE: Kingdom of France -> France's blue);
//  4. the modern table entry of the name, when it is not disputed;
//  5. else a computed colour from COMPUTED, stable for the key (ruler, else name) in all years.
// A lineage has its own colour or takes the colour of a modern state (`modern`, no copy of the hex).
// Peoples (peoples.js) get no identity: only the terrain shows (isPeopleArea; a people under a state ruler
// takes the ruler's colour).
// Neighbours: areas that touch in any snapshot before 2000 must differ by MIN_NEIGHBOUR_DELTA_E (CIEDE2000,
// checked in test/unit/identity.test.js). Famous colours win: a computed colour that is too close to a
// neighbour takes another palette slot (colour-repairs.json, written by scripts/colours/repair.mjs).
import { COUNTRIES, countryOf, deltaE2000 } from './countries.js';
import { PEOPLES } from './peoples.js';
import REPAIRS from './colour-repairs.json' with { type: 'json' };

/** Lineage id -> its own colour, or `modern`: the COUNTRIES key whose colour it takes (no copy of the hex).
 *  A lineage is one state through its names and dynasties (spec 2.2, 5a). Famous colours win; a less famous
 *  lineage that touches a famous one takes a colour apart from it (its reason says so). A lineage with a
 *  modern entry keeps that entry's hue (`modern:`). The rest of the states take a computed colour.
 *  @type {Record<string, { colour?: string, modern?: string }>} */
export const LINEAGES = {
  // Europe: the west
  france: { modern: 'France' }, // why: bleu de France from the Franks and Capetians to the Republic (spec 2.2 example; Francia is the root of France, as in CK)
  england: { modern: 'United Kingdom' }, // why: British red (redcoats, strategy-game red) for England, Great Britain and the Empire
  scotland: { colour: '#2b5fa8' }, // why: saltire blue
  ireland: { modern: 'Éire' }, // why: Irish green
  brittany: { colour: '#5a5560' }, // why: ermine black of the Breton arms, softened
  normandy: { colour: '#b0473a' }, // why: the red of the Norman leopards
  burgundy: { colour: '#8c3a64' }, // why: Burgundian wine red (the Valois dukes' colour in strategy games)
  spain: { modern: 'Kingdom of Spain' }, // why: Castilian gold from Castile and León to the Spanish Empire; the Spanish Habsburgs and the viceroyalties take it (spec 5)
  aragon: { colour: '#bc5b34' }, // why: the red of the Aragonese bars toward orange (their gold is Castile's), apart from British red
  navarre: { colour: '#7d3f73' }, // why: Navarrese crimson-purple, apart from Castilian gold and Aragonese red
  portugal: { colour: '#843c3d' }, // why: Portuguese crimson (modern #a6192e) darkened to wine before 2000, as Malawi: in the colonial empires the British red is the more famous, and the full crimson is too close to it
  netherlands: { modern: 'Netherlands' }, // why: Oranje from the Dutch Republic to the Dutch East Indies
  belgium: { colour: '#e24925' }, // why: Red Devils red (modern #e30613) toward vermilion before 2000, as Malawi: apart from the British red of its colonial neighbours (Belgian Congo, Ruanda)
  swiss: { modern: 'Swiss Confederation' }, // why: Swiss red
  // Europe: the north
  denmark: { modern: 'Denmark' }, // why: Dannebrog red (the modern Danish state)
  denmark_norway: { colour: '#a95162' }, // why: Danish crown red: the Dannebrog hue of modern Denmark (#c60c30) with lower saturation and lightness only, as Malawi: the less famous neighbour of British, Polish and Norwegian reds
  norway: { modern: 'Kingdom of Norway' }, // why: Norwegian flag red
  sweden: { modern: 'Kingdom of Sweden' }, // why: Swedish blue from the kingdom to the Swedish Empire
  finland: { modern: 'Republic of Finland' }, // why: Finnish snow white
  iceland: { modern: 'Republic of Iceland' }, // why: Icelandic blue
  // Europe: the centre
  hre: { colour: '#b07f2a' }, // why: imperial gold, a dark ochre apart from Castilian gold, papal yellow and the Habsburg cream
  habsburg: { colour: '#e6d29a' }, // why: Habsburg cream (user; spec 2.2), the Austrian lands from the House of Habsburg to Austria-Hungary
  austria: { modern: 'Second Republic of Austria' }, // why: the Austrian republics keep the modern white (the cream is the Habsburg monarchy's)
  germany: { modern: 'Federated Republic of Germany' }, // why: Prussian grey, from Brandenburg and Prussia to Germany
  teutonic: { colour: '#2e2c2a' }, // why: the black cross of the Teutonic knights
  bavaria: { colour: '#9db0c7' }, // why: pale Bavarian lozenge blue (lighter than Hellenic blue)
  saxony: { colour: '#3f8f4a' }, // why: Saxon green (the rue crown)
  hungary: { modern: 'Hungary' }, // why: Hungarian green
  bohemia: { modern: 'Czech Republic' }, // why: Bohemian blue (Czech flag)
  poland: { modern: 'Republic of Poland' }, // why: Polish red from the Piasts to the Commonwealth and the republics
  lithuania: { modern: 'Republic of Lithuania' }, // why: Lithuanian yellow
  latvia: { colour: '#972a34' }, // why: Latvian carmine (modern #9e3039), deeper before 2000, as Malawi: apart from the Polish red of the Second Republic
  // Europe: Italy
  rome: { colour: '#6e3b8e' }, // why: imperial purple: Rome from the kingdom to the Byzantine Empire, one lineage
  etruria: { colour: '#b5653a' }, // why: Etruscan terracotta
  italy: { modern: 'Republic of Italy' }, // why: Italian green, from Savoy and Sardinia-Piedmont to the Kingdom of Italy
  venice: { colour: '#2f8fa0' }, // why: Venetian lagoon teal (strategy-game Venice)
  genoa: { colour: '#e8776c' }, // why: Genoese coral red, lighter than Aragonese red and Monegasque red
  papal: { colour: '#c9a0d0' }, // why: episcopal violet of the Papal States (papal yellow is too close to the Habsburg cream and Castilian gold around it)
  milan: { colour: '#7491ac' }, // why: Visconti blue-grey (the biscione arms), lighter than Venetian teal
  tuscany: { colour: '#a04d7a' }, // why: Medici crimson-violet of Florence and Tuscany
  sicily: { colour: '#6a7db7' }, // why: Neapolitan blue, lighter than France's and Serbia's blues
  lombards: { colour: '#8f9a4e' }, // why: Lombard olive
  ostrogoths: { colour: '#a3804f' }, // why: Gothic ochre
  visigoths: { colour: '#a25f2b' }, // why: Visigothic rust, apart from Ostrogothic ochre
  vandals: { colour: '#4f7a8f' }, // why: Vandal sea blue (the Carthage of the Vandals)
  // Europe: the east and the Balkans
  russia: { modern: 'Russian Federation' }, // why: Russian green of strategy games, from Muscovy to the USSR
  kievan_rus: { colour: '#c49a3a' }, // why: Kievan gold (the golden domes of Kiev)
  novgorod: { colour: '#9d613b' }, // why: Novgorod brick brown (strategy-game Novgorod), apart from the Danish crown red
  serbia: { modern: 'Republic of Serbia' }, // why: Serbian blue, also for Yugoslavia
  bulgaria: { modern: 'Republic of Bulgaria' }, // why: Bulgarian green from the Bulgar khanate to the republic
  croatia: { modern: 'Republic of Croatia' }, // why: Croatian checker red
  bosnia: { modern: 'Bosnia and Herzegovina' }, // why: Bosnian gold
  romania: { modern: 'Romania' }, // why: Romanian yellow for Wallachia, Moldavia and Romania
  albania: { modern: 'Republic of Albania' }, // why: Albanian black
  greece: { modern: 'Third Hellenic Republic' }, // why: Hellenic blue from Mycenae and the city-states to modern Greece
  macedon: { colour: '#c8423a' }, // why: Macedonian red (the Argead star on red)
  georgia: { modern: 'Georgia' }, // why: Georgian white with the red cross
  armenia: { modern: 'Republic of Armenia' }, // why: Armenian apricot
  dacia: { colour: '#7a6a9a' }, // why: Dacian draco violet
  // Mediterranean, Near East and the Islamic world
  egypt: { modern: 'Arab Republic of Egypt' }, // why: Egyptian sand gold from the pharaohs and the Ptolemies to the modern state
  carthage: { colour: '#564596' }, // why: Punic indigo-violet, Phoenicia to Carthage (the purple of Rome is darker and redder)
  numidia: { colour: '#b58a4a' }, // why: Numidian ochre
  seleucid: { colour: '#3d6fb3' }, // why: Seleucid blue (Imperator)
  pergamon: { colour: '#7aa05a' }, // why: Attalid green
  pontus: { colour: '#a0603a' }, // why: Pontic copper
  nabataea: { colour: '#c98a5a' }, // why: the rose sandstone of Petra
  himyar: { colour: '#8a6a4a' }, // why: Himyarite umber
  assyria: { colour: '#9a3f2f' }, // why: Assyrian brick red
  babylon: { colour: '#2f5fa0' }, // why: Ishtar Gate blue
  akkad: { colour: '#b0743a' }, // why: Akkadian bronze
  sumer: { colour: '#c9a46a' }, // why: Sumerian clay
  hittite: { colour: '#8a6a3a' }, // why: Hittite bronze-brown
  elam: { colour: '#5f8a6a' }, // why: Elamite glazed green
  urartu: { colour: '#8a5f9a' }, // why: Urartian violet
  persia: { modern: 'Islamic Republic of Iran' }, // why: Persian green from the Medes and Achaemenids to Qajar and Pahlavi Iran
  umayyad: { colour: '#a9bd8a' }, // why: Umayyad white, shown as a pale sage so it reads on paper; the Caliphate of Córdoba continues it
  abbasid: { colour: '#45403a' }, // why: Abbasid black
  fatimid: { colour: '#5aa86a' }, // why: Fatimid green
  buyid: { colour: '#8a6a9a' }, // why: Buyid violet
  mamluk: { colour: '#d6a640' }, // why: Mamluk yellow (the sultans' banner)
  seljuk: { colour: '#5b7fa8' }, // why: Seljuk blue (tile blue of Konya)
  ghaznavid: { colour: '#8c8a3a' }, // why: Ghaznavid olive
  khwarezm: { colour: '#b0603a' }, // why: Khwarazmian rust
  crusaders: { colour: '#e0dcd0' }, // why: crusader white with the red cross, a stone white
  ottoman: { colour: '#1c7471' }, // why: Ottoman green, the deep blue-green of strategy games (apart from Persian, Russian, Saudi, Italian and Bulgarian greens)
  trebizond: { colour: '#a0507a' }, // why: Komnenian purple-red
  saudi: { modern: 'Kingdom of Saudi Arabia' }, // why: Saudi green
  oman: { colour: '#e34728' }, // why: Omani red (modern #db161b) toward vermilion before 2000, as Malawi: the British red of its protectorate neighbours is the more famous
  yemen: { modern: 'Republic of Yemen' }, // why: Yemeni black
  afghanistan: { modern: 'Afghanistan' }, // why: Afghan red-brown from the Hotaki and Durrani empires on
  // North Africa
  morocco: { modern: 'Morocco' }, // why: Moroccan red from the Marinids and Saadians on
  tunisia: { modern: 'Republic of Tunisia' }, // why: Tunisian red
  hafsid: { colour: '#6a8fb0' }, // why: Hafsid sky blue
  almoravid: { colour: '#b8925a' }, // why: Almoravid sand
  almohad: { colour: '#dd7e2a' }, // why: Almohad orange, apart from Almoravid sand
  zayyanid: { colour: '#7a9a8a' }, // why: Zayyanid grey-green
  // The steppe and Central Asia
  scythia: { colour: '#b88350' }, // why: Scythian gold-brown, lighter than Pontic copper
  xiongnu: { colour: '#7a4a2a' }, // why: Xiongnu dark umber
  gokturk: { colour: '#3a8fc0' }, // why: Gök (sky) blue of the Göktürks
  khazars: { colour: '#c08a5a' }, // why: Khazar tan
  avars: { colour: '#727337' }, // why: Avar dark olive
  uyghur: { colour: '#4a9a8a' }, // why: Uyghur teal
  kushan: { colour: '#9a5a8a' }, // why: Kushan plum, apart from Mauryan ochre
  bactria: { colour: '#788ebb' }, // why: Bactrian Greek blue, lighter than Seleucid blue
  rouran: { colour: '#7a7a9a' }, // why: Rouran slate
  volga_bulgaria: { colour: '#7aa24a' }, // why: Volga Bulgar green, lighter than Danube Bulgarian green
  mongol: { colour: '#5b85c5' }, // why: Mongol sky blue (the Eternal Blue Sky), lighter than Swedish blue: the Mongol Empire and the Great Khanate
  mongolia: { modern: 'Mongolia' }, // why: Mongolian blue, the modern state
  golden_horde: { colour: '#d68f2e' }, // why: the gold of the Golden Horde, toward orange: apart from Qing yellow and Lithuanian yellow
  chagatai: { colour: '#96a5cd' }, // why: Chagatai pale blue, lighter than the Mongol sky blue
  ilkhanate: { colour: '#b8473b' }, // why: Ilkhanid red
  timurid: { colour: '#48b6ac' }, // why: Timurid turquoise (the domes of Samarkand), greener than Kazakh sky blue
  kazakh: { modern: 'Kazakhstan' }, // why: Kazakh sky blue
  khiva: { colour: '#a86a3a' }, // why: Khivan brown
  kokand: { colour: '#7a8fa0' }, // why: Kokand grey-blue
  dzungar: { colour: '#6b4f8a' }, // why: Oirat violet
  crimea: { colour: '#478798' }, // why: Crimean steel-teal (the Giray tamga), apart from Kazakh sky blue and Ottoman green
  kazan: { colour: '#7f6a3a' }, // why: Kazan bronze
  astrakhan: { colour: '#a07a5a' }, // why: Astrakhan tan
  sibir: { colour: '#5f8777' }, // why: Siberian fir green, lighter than the Russian green
  nogai: { colour: '#a09668' }, // why: Nogai steppe tan
  kara_khitai: { colour: '#a090c0' }, // why: Khitan lilac
  // East Asia
  china: { colour: '#e8b93a' }, // why: imperial yellow: one China lineage from the Shang to the Qing
  roc: { modern: 'Republic of China' }, // why: Kuomintang blue
  prc: { modern: "People's Republic of China" }, // why: Chinese red
  liao: { colour: '#8a6ab0' }, // why: Khitan violet
  western_xia: { colour: '#b07a8a' }, // why: Tangut rose
  tibet: { colour: '#aa5f5b' }, // why: Tibetan maroon, lightened: apart from British red and Durrani red-brown
  japan: { modern: 'Japan' }, // why: Japanese red (hinomaru), Yamato to the Empire of Japan
  ryukyu: { colour: '#c8705a' }, // why: Ryukyu coral
  korea: { colour: '#2c6498' }, // why: Korean blue (strategy-game Joseon), deep: apart from the Mongol sky blue
  goguryeo: { colour: '#9d4540' }, // why: Goguryeo red
  // South and Southeast Asia
  maurya: { colour: '#cd5e14' }, // why: Mauryan saffron-red, apart from Kushan and Scythian colours
  satavahana: { colour: '#9a7a4a' }, // why: Satavahana umber
  gupta: { colour: '#d8a040' }, // why: Gupta gold (the golden age)
  chola: { colour: '#b8402a' }, // why: Chola tiger red
  delhi: { colour: '#a9673b' }, // why: red sandstone of Delhi (the Qutb Minar), apart from Persian green and the Deccan sultanates
  bahmani: { colour: '#3a8a5a' }, // why: Bahmani green
  vijayanagara: { colour: '#8a4fa0' }, // why: Vijayanagara violet
  bengal: { colour: '#549189' }, // why: Bengal teal, apart from Mughal emerald
  mughal: { colour: '#1f7a5c' }, // why: Mughal emerald (strategy-game Mughals)
  maratha: { colour: '#c47f0c' }, // why: Maratha saffron (the bhagwa flag), deepened: apart from Oranje, Qing yellow and Asaf Jahi colours
  sikh: { colour: '#d1692f' }, // why: Sikh kesri (saffron-orange of the Nishan Sahib), apart from Qing yellow, Maratha saffron and Nepalese blue
  mysore: { colour: '#823862' }, // why: Mysore plum
  hyderabad: { colour: '#7f9f6a' }, // why: Asaf Jahi green-grey, apart from Maratha saffron
  nepal: { modern: 'Nepal' }, // why: Nepalese crimson-blue
  bhutan: { colour: '#d4c78f' }, // why: Bhutanese yellow (modern #ffd520), pale before 2000, as Malawi: the Qing imperial yellow next door is the more famous
  srilanka: { modern: 'Sri Lanka' }, // why: Sri Lankan maroon, Kandy and Ceylon
  khmer: { modern: 'Kingdom of Cambodia' }, // why: Khmer blue, Angkor to Cambodia
  siam: { modern: 'Kingdom of Thailand' }, // why: Siamese indigo, Sukhothai and Ayutthaya to Thailand
  lan_xang: { modern: 'Communist Laos' }, // why: Lao green, Lan Xang to Laos
  lan_na: { colour: '#a07040' }, // why: Lan Na teak brown
  champa: { colour: '#a0607a' }, // why: Cham rose
  srivijaya: { colour: '#c46a3a' }, // why: Srivijaya copper
  majapahit: { colour: '#a0302f' }, // why: Majapahit red (the red-white banner)
  mataram: { colour: '#6a8a3a' }, // why: Mataram green
  aceh: { colour: '#3a7a5a' }, // why: Acehnese green
  malacca: { colour: '#c0a03a' }, // why: Malaccan gold
  brunei: { modern: 'Sultanate of Brunei' }, // why: Brunei yellow
  // Africa
  kush: { colour: '#8b5a2b' }, // why: Kushite bronze-brown
  aksum: { colour: '#309a08' }, // why: Ethiopian green (modern #078930), brighter before 2000, as Malawi: apart from the Italian green of its colonial neighbours
  makuria: { colour: '#78669e' }, // why: Nubian grey-violet, apart from Roman purple
  ghana_empire: { colour: '#8c7f34' }, // why: Wagadu gold-olive, apart from Almoravid sand
  mali: { modern: 'Mali Federation' }, // why: Malian gold (Mansa Musa), Mali Empire to Mali
  songhai: { colour: '#b8682e' }, // why: Songhai clay red
  kanem: { colour: '#5a8a8a' }, // why: Kanem-Bornu slate teal
  hausa: { colour: '#7a9a5a' }, // why: Hausa green
  sokoto: { colour: '#4f8a3a' }, // why: Sokoto green
  mossi: { colour: '#5a6a9a' }, // why: Mossi indigo
  oyo: { colour: '#8a3a4a' }, // why: Oyo crimson-brown
  benin: { colour: '#a0522d' }, // why: Benin bronze
  dahomey: { colour: '#6a4a6a' }, // why: Dahomey dark plum
  ashanti: { colour: '#d4a017' }, // why: the Golden Stool of Asante
  kongo: { colour: '#6a4a9a' }, // why: Kongo violet
  great_zimbabwe: { modern: 'Republic of Zimbabwe' }, // why: Zimbabwean red, Great Zimbabwe to Zimbabwe
  zulu: { colour: '#4a3a2a' }, // why: Zulu dark (the black shields)
  funj: { colour: '#9a8a3a' }, // why: Funj olive
  darfur: { colour: '#b07a4a' }, // why: Darfur tan
  wadai: { colour: '#6a7a4a' }, // why: Wadai olive-grey
  merina: { modern: 'Madagascar' }, // why: Malagasy red, Merina to Madagascar
  zanzibar: { colour: '#b07a3a' }, // why: clove brown of Zanzibar (its plain red is too close to Omani, Portuguese and British reds)
  transvaal: { colour: '#6a8a4a' }, // why: Vierkleur green of the Boer republics
  south_africa: { modern: 'South Africa' }, // why: South African green
  liberia: { modern: 'Republic of Liberia' }, // why: Liberian blue
  gabon: { colour: '#4681c6' }, // why: Gabonese blue (modern #3a75c4) lighter before 2000, as Malawi: apart from the French blue of its colonial neighbours
  cameroon: { colour: '#d65534' }, // why: Cameroonian red (modern #ce1126) toward vermilion before 2000, as Malawi: apart from the British red of its colonial neighbours
  ghana: { colour: '#f44443' }, // why: Ghanaian red (modern #ce1126) lighter before 2000, as Malawi: apart from the British red of the Gold Coast in its first year
  // The Americas
  usa: { modern: 'United States' }, // why: American blue
  csa: { colour: '#8d8a82' }, // why: Confederate grey
  canada: { modern: 'Canada' }, // why: Canadian red
  mexico: { modern: 'Mexico' }, // why: Mexican green
  brazil: { modern: 'Republic of Brazil' }, // why: Brazilian yellow from the Empire of Brazil on
  argentina: { modern: 'Argentine Republic' }, // why: Albiceleste blue
  colombia: { modern: 'Republic of Colombia' }, // why: Colombian blue
  peru: { modern: 'Republic of Peru' }, // why: Peruvian white
  chile: { modern: 'Republic of Chile' }, // why: Chilean red
  venezuela: { modern: 'Venezuela' }, // why: Vinotinto
  bolivia: { modern: 'Bolivia' }, // why: Bolivian green
  cuba: { modern: 'Communist Cuba' }, // why: Cuban red
  haiti: { modern: 'Republic of Haiti' }, // why: Haitian blue
  hawaii: { colour: '#c8603a' }, // why: Hawaiian red (the feather cloaks)
  aztec: { colour: '#2aa198' }, // why: Mexica turquoise (xiuhuitl); the Triple Alliance and the lands of its realm in 1492
  tarascan: { colour: '#4a6aa8' }, // why: P’urhépecha blue
  mixtec: { colour: '#b5523b' }, // why: Mixtec codex red
  zapotec: { colour: '#8a6a2a' }, // why: Zapotec earth
  maya: { colour: '#5a9a6a' }, // why: Maya jade green, the city-states and kingdoms of Yucatán
  chimu: { colour: '#7a4a8a' }, // why: Chimú violet
  inca: { colour: '#d98c1f' }, // why: Inca sun gold-orange (Inti); the Inca Empire and the lands of its realm in 1492
  wari: { colour: '#62658a' }, // why: Wari slate blue, apart from Chimú violet
  tiwanaku: { colour: '#9a5a3a' }, // why: Tiwanaku stone red
  iroquois: { colour: '#5b3f8c' }, // why: Hiawatha-belt purple: the Haudenosaunee confederacy and its five nations
  // Late additions
  malawi: { colour: '#ea5d53' }, // why: Malawi red (modern #ce1126) at the same hue, lighter and less saturated: the full red is too close to the British red and Portuguese crimson of its colonial neighbours (1964-1999)
};

/** Lineage id -> the border names of its states (as an area's `name` or `ruler`), oldest first. Each name
 *  is in one lineage only (tested); the spellings are those of the border data. */
export const LINEAGE_NAMES = {
  // Europe: the west
  france: ['Kingdom of the Franks', 'Frankish Kingdom', 'Franks', 'Salian Franks', 'Ripuarian Franks',
    'Carolingian Empire', 'West Franks', 'West Francia', 'Kingdom of France', 'France', 'French Directory',
    'French Consulate', 'First French Empire', 'Bourbon Kingdom of France', 'French Second Republic',
    'Second French Empire', 'French Third Republic', 'France Antarctique', 'French India', 'French Algeria',
    'French Africa', 'French West Africa', 'French Equatorial Africa', 'French Indochina', 'French Indo-China',
    'French Cameroons', 'French Somaliland', 'French Mandate for Syria and Lebanon', 'Algeria (France)',
    'Madagascar (France)', 'Morocco (France)', 'Congo (France)', 'Martinique (France)', 'Germany (France)',
    'First French colonial empire', 'French Louisiana'],
  england: ['Anglo-Saxon England', 'Kingdom of England', 'England', 'Norman England', 'Angevin Empire',
    'Commonwealth of England', 'Kingdom of Great Britain', 'Great Britain',
    'United Kingdom of Great Britain and Ireland', 'United Kingdom', 'British Empire', 'British East India Company',
    'British Raj', 'British American colonies', 'British Ceylon', 'British Guiana', 'British Gold Coast',
    'British East Africa', 'British Somaliland', 'British Protectorate', "Rupert's Land", 'New South Wales',
    'New South Wales (UK)', 'Western Australia (UK)', 'Queensland (UK)', 'South Australia (UK)',
    'Northern Territory (UK)', 'Anglo-Egyptian Sudan', 'Germany (UK)', 'Yemen (UK)', 'Tripolitana (UK Lybia)',
    'Oman (British Raj)', 'English territory', 'English Colonial Empire'],
  scotland: ['Kingdom of Scotland', 'Scotland'],
  ireland: ['Irish Catholic Confederation', 'Irish Free State'],
  brittany: ['Kingdom of Brittany', 'Duchy of Brittany', 'Britany'],
  normandy: ['Duchy of Normandy'],
  burgundy: ['Burgundians', 'Burgundian Kingdom', 'Free County of Burgundy', 'Duchy of Burgundy'],
  spain: ['Kingdom of León', 'León', 'Castilla', 'Kingdom of Castile', 'Castile', 'Castille', 'Spain',
    'Spanish Habsburg', 'Habsburg Netherlands', 'Viceroyalty of New Spain', 'Viceroyalty of Peru',
    'Viceroyalty of New Granada', 'Viceroyalty of the Río de la Plata', 'Cuba (Spain)', 'Hispaniola (Spain)',
    'Santo Domingo (Spain)', 'Florida (Spain)', 'Spanish Empire', 'Kingdom of Spain', 'First Spanish Republic',
    'Spanish Nationalists', 'Spanish Guinea', 'Spanish Morocco', 'Spanish Sahara'],
  aragon: ['County of Aragon', 'Kingdom of Aragon', 'Crown of Aragon'],
  navarre: ['Navarre', 'Kingdom of Navarre'],
  portugal: ['Kingdom of Portugal', 'Portugal', 'Portuguese Empire', 'Portuguese Africa', 'Portuguese Ceylon',
    'Portuguese Colonies', 'Portuguese Brazil', 'Portuguese East Africa', 'Portuguese Guinea', 'Angola (Portugal)',
    'Mozambique (Portugal)', 'Guinea-Bissau (Portugal)', 'Viceroyalty of Brazil'],
  netherlands: ['County of Holland', 'Dutch Republic', 'New Netherland', 'Dutch Brazil', 'Dutch Formosa',
    'Dutch Cape Colony', 'Dutch Gold Coast', 'Ceylon (Dutch)', 'Dutch Ceylon', 'Guyana (Netherlands)', 'Neterlands',
    'Dutch East Indies', 'Batavian Republic', 'Dutch settlements',
    'Sovereign Principality of the United Netherlands', 'United Kingdom of Netherlands', 'Netherlands',
    'Dutch Guiana', 'Dutch Guinea'],
  belgium: ['Kingdom of Belgium', 'Belgium', 'Belgian Congo', 'Rwanda (Belgium)', 'Zaire (Belgium)'],
  swiss: ['Swiss Confederation'],
  // Europe: the north
  denmark: ['Denmark'],
  denmark_norway: ['Kingdom of Denmark', 'Norway-Denmark', 'Denmark-Norway', 'Kalmar Union'],
  norway: ['Kingdom of Norway', 'Norway'],
  sweden: ['Sweden', 'Kingdom of Sweden', 'New Sweden', 'Swedish Empire', 'United Kingdoms of Sweden and Norway'],
  finland: ['Finland'],
  iceland: ['Icelandic Commonwealth', 'Kingdom of Iceland', 'Iceland'],
  // Europe: the centre
  hre: ['East Franks', 'East Francia', 'Kingdom of Germany', 'Holy Roman Empire', 'Holy Roman Empire Minor States'],
  habsburg: ['House of Habsburg', 'Habsburg Monarchy', 'Austrian Netherlands', 'Milano (Austria)', 'Austria',
    'Habsburg Austria', 'Austrian Empire', 'Austria-Hungary', 'Austria Hungary', 'Austro-Hungarian Empire'],
  austria: ['Republic of Austria'],
  germany: ['Margraviate of Brandenburg', 'Electorate of Brandenburg', 'Duchy of Prussia', 'Brandenburg-Prussia',
    'Kingdom of Prussia', 'Brandenburg', 'Prussia', 'German Confederation', 'North German Confederation',
    'German Empire', 'German Africa', 'German South-West Africa', 'German E. Africa (Tanganyika)', 'Germany',
    'Nazi Germany', 'Federal Republic of Germany'],
  teutonic: ['Livonian Brothers of the Sword', 'Teutonic Order', 'Livonian Conference'],
  bavaria: ['Bavarians', 'Duchy of Bavaria', 'Bavaria', 'Kingdom of Bavaria'],
  saxony: ['Electorate of Saxony', 'Kingdom of Saxony', 'Saxony'],
  hungary: ['Kingdom of Hungary', 'Eastern Hungarian Kingdom', 'Hungary', 'Hungarian Republic'],
  bohemia: ['Kingdom of Bohemia', 'Czechoslovakia'],
  poland: ['Kingdom of Poland', 'Duchies of Poland', 'Duchy of Greater Poland', 'Poland',
    'Polish-Lithuania Kingdom', 'House of Jagiellon', 'Polish-Lithuanian Commonwealth', 'Pro-Swedish Poland',
    'Polish Armed Forces', 'Second Polish Republic'],
  lithuania: ['Grand Duchy of Lithuania', 'Kingdom of Lithuania', 'Lithuania'],
  latvia: ['Republic of Latvia'],
  // Europe: Italy
  rome: ['Roman Kingdom', 'Roman Republic', 'Rome', 'Roman Empire', 'Rome (Diocletianus)', 'Rome (Maximian)',
    'Rome (Constantinus)', 'Rome (Galerius)', 'Western Roman Empire', 'Eastern Roman Empire', 'Byzantine Empire'],
  etruria: ['Etruscans'],
  italy: ['Kingdom of Italy', 'County of Savoy', 'House of Savoy', 'Savoy', 'Savoy-Piedmont', 'Sardinia-Piedmont',
    'Kingdom of Sardinia', 'Italian Africa', 'Italy', 'Italian Somaliland', 'Libya (IT)', 'Eritrea (Italy)',
    'Ethiopia (Italy)'],
  venice: ['Venice', 'Republic of Venice'],
  genoa: ['Republic of Genoa', 'Genoa'],
  papal: ['Papal States'],
  milan: ['Duchy of Milan', 'Milan'],
  tuscany: ['Republic of Florence', 'Florence', 'Tuscany', 'Grand Duchy of Tuscany'],
  sicily: ['Duchy of Naples', 'Norman Italy', 'Kingdom of Sicily', 'House of Anjou-Sicily', 'Sicily',
    'Kingdom of Naples', 'Naples', 'Kingdom of Naples (Napoleonic)', 'Kingdom of the Two Sicilies'],
  lombards: ['Lombards', 'Lombard duchies'],
  ostrogoths: ['Ostrogoths', 'Ostrogothic Kingdom'],
  visigoths: ['Visigoths', 'Visigothic Kingdom'],
  vandals: ['Vandals', 'Vandal Kingdom'],
  // Europe: the east and the Balkans
  russia: ['Grand Principality of Moscow', 'Grand Duchy of Moscow', 'Tsardom of Muscovy', 'Tsardom of Russia',
    'Russian Empire', 'Russia', 'South Russia', 'USSR', 'Union of Soviet Socialist Republics'],
  kievan_rus: ["Rus' Khaganate", "Kievan Rus'", 'Principality of Kiev'],
  novgorod: ['Novgorod Republic', 'Principality of Novgorod', 'Novgorod'],
  serbia: ['Principality of Serbia', 'Grand Principality of Serbia', 'Kingdom of Serbia', 'Serbian Empire',
    'Serbian Despots', 'Serbia', 'Yugoslavia', 'Socialist Federal Republic of Yugoslavia'],
  bulgaria: ['Old Great Bulgaria', 'Danube Bulgars', 'First Bulgarian Empire', 'Bulgaria', 'Kingdom of Bulgaria',
    "People's Republic of Bulgaria"],
  croatia: ['Duchy of Croatia', 'Croatian kingdom', 'Kingdom of Croatia', 'Croatia', 'Independent State of Croatia'],
  bosnia: ['Banate of Bosnia', 'Kingdom of Bosnia', 'Bosnia', 'Bosnia-Herzegovina'],
  romania: ['Principality of Wallachia', 'United Principalities of Moldavia and Wallachia', 'Kingdom of Romania',
    'Socialist Republic of Romania'],
  albania: ['Albanian Principalities', 'Albania', "People's Socialist Republic of Albania"],
  greece: ['Mycenaean Greece', 'Greek city-states', 'Greek City-States', 'Greek colonies', 'Greek Colonies',
    'First Hellenic Republic', 'Greece', 'Kingdom of Greece', 'Greek junta'],
  macedon: ['Macedonian Empire', 'Kingdom of Antigonus', 'Antigonid Macedonia', 'Macedon and Hellenic League'],
  georgia: ['Georgian Kingdom', 'Kingdom of Georgia'],
  armenia: ['Kingdom of Armenia', 'Armenia', 'Bagratid Armenia'],
  dacia: ['Dacians', 'Dacia'],
  // Mediterranean, Near East and the Islamic world
  egypt: ['Early Dynastic Period of Egypt', 'Old Kingdom of Egypt', 'Lower Egypt', 'Upper Egypt',
    'Middle Kingdom of Egypt', 'Seventeenth Dynasty of Egypt', 'New Kingdom of Egypt',
    'Twenty-second Dynasty of Egypt', 'Twenty-third Dynasty of Egypt', 'Twenty-sixth Dynasty of Egypt',
    'Thirtieth Dynasty of Egypt', 'Ptolemaic Kingdom', 'Egypt', 'Muhammad Ali dynasty', 'Khedivate of Egypt',
    'Harer (Egypt)', 'Kingdom of Egypt', 'Republic of Egypt'],
  carthage: ['Phoenicia', 'Phoenician Empire', 'Phoenician Colonies', 'Carthage', 'Carthaginian Empire'],
  numidia: ['Kingdom of Numidia', 'Numidia', 'Mauretania'],
  seleucid: ['Seleucid Empire', 'Seleucid Kingdom'],
  pergamon: ['Kingdom of Pergamon', 'Pergamon'],
  pontus: ['Kingdom of Pontus', 'Bosporan Kingdom'],
  nabataea: ['Nabataeans', 'Nabatean Kingdom'],
  himyar: ['Himyarite Kingdom'],
  assyria: ['Assyria', 'Neo-Assyrian Empire'],
  babylon: ['Babylonia', 'Neo-Babylonian Empire'],
  akkad: ['Akkadian Empire'],
  sumer: ['Sumerian City-States', 'Ur'],
  hittite: ['Hittites', 'Neo-Hittite states'],
  elam: ['Elam'],
  urartu: ['Urartu', 'Kingdom of Urartu'],
  persia: ['Median Kingdom', 'Achaemenid Empire', 'Parthia', 'Parthian Empire', 'Sasanian Empire',
    'Sasanian dependencies', 'Safavid Dynasty', 'Safavid Empire', 'Zand Dynasty', 'Qajar Dynasty',
    'Pahlavi Dynasty'],
  umayyad: ['Umayyad Caliphate', 'Emirate of Córdoba', 'Caliphate of Córdoba'],
  abbasid: ['Abbasid Caliphate', 'Abbasid Caliphate/Buyid Dynasty'],
  fatimid: ['Fatimid Caliphate'],
  buyid: ['Buyid Dynasty', 'Buwayhid Emirates'],
  mamluk: ['Mamluk Sultanate', 'Mamluke Sultanate'],
  seljuk: ['Seljuk Dynasty', 'Seljuk Empire', 'Great Seljuk Empire', 'Sultanate of Rum', 'Seljuk Caliphate'],
  ghaznavid: ['Ghaznavid Empire', 'Ghaznavid Emirate'],
  khwarezm: ['Khwarezmid Dynasty'],
  crusaders: ['Kingdom of Jerusalem'],
  ottoman: ['Ottoman Empire', 'Ottoman Tripolitania', 'Ottoman Sultanate'],
  trebizond: ['Empire of Trebizond', 'Trebizond'],
  saudi: ['Saudi Arabia'],
  oman: ['Oman', 'Omani Slave Coast', 'Sultanate of Muscat and Oman', 'Imamate of Oman', 'Muscat and Oman',
    'Sultanate of Oman'],
  yemen: ['Yemen', 'Imamate of Yemen', 'North Yemen'],
  afghanistan: ['Hotaki Dynasty', 'Durrani Empire', 'Durrani Dynasty', 'Emirate of Afghanistan',
    'Kingdom of Afghanistan', 'Republic of Afghanistan'],
  // North Africa
  morocco: ['Morocco'],
  tunisia: ['Beylik of Tunis', 'Tunisia'],
  hafsid: ['Hafsid Dynasty', 'Hafsid Caliphate'],
  almoravid: ['Almoravid Dynasty'],
  almohad: ['Almohad Caliphate'],
  zayyanid: ['Zayyanid dynasty', 'Zayyanid Caliphate'],
  // The steppe and Central Asia
  scythia: ['Scythia', 'Scythians'],
  xiongnu: ['Xiongnu', 'Southern Xiongnu', 'S. Xiongnu'],
  gokturk: ['Göktürk Khaganate', 'Western Göktürks', 'Eastern Göktürks', 'Göktürks', 'Western Gokturk Khaganate'],
  khazars: ['Khazaria', 'Khazars'],
  avars: ['Avar Khaganate', 'Avars'],
  uyghur: ['Uyghur Khaganate'],
  kushan: ['Kushan Empire', 'Eastern Kushans', 'Western Kushans'],
  bactria: ['Greco-Bactrian Kingdom'],
  rouran: ['Ruanruan', 'Rouran Khaganate'],
  volga_bulgaria: ['Volga Bulgaria', 'Volga Bulgars', 'Bulgar Khanate'],
  mongol: ['Mongol Empire', 'Great Khanate', 'Northern Yuan', 'Mongol Khanate'],
  mongolia: ['Great Mongol State', "Mongolian People's Republic"],
  golden_horde: ['Khanate of the Golden Horde', 'Blue Horde', 'White Horde', 'Golden Horde'],
  chagatai: ['Chagatai Khanate', 'Eastern Chagatai Khanate', 'Eastern Moghulistan'],
  ilkhanate: ['Ilkhanate'],
  timurid: ['Timurid Empire'],
  kazakh: ['Kazakh Khanate', 'Quazaq Khanate', 'Small Horde'],
  khiva: ['Khanate of Khiva', 'Khiva Khanate'],
  kokand: ['Khanate of Kokand'],
  dzungar: ['Oirat Confederation', 'Dzungar Khanate'],
  crimea: ['Crimean Khanate'],
  kazan: ['Khanate of Kazan', 'Kazan Khanate'],
  astrakhan: ['Astrakhan Khanate'],
  sibir: ['Khanate of Sibir'],
  nogai: ['Nogai Horde'],
  kara_khitai: ['Kara-Khitans', 'Kara Khitai Khaganate'],
  // East Asia
  china: ['Shang Dynasty', 'Zhou Dynasty', 'Han Dynasty', 'Han Empire', 'Western Jin', 'Sui Dynasty', 'Sui Empire',
    'Tang Dynasty', 'Tang Empire', 'Northern Song', 'Southern Song', 'Yuan Dynasty', 'Ming Dynasty',
    'Southern Ming', 'Later Jin Dynasty', 'Qing Dynasty', 'Qing Empire', 'Manchu Empire'],
  roc: ['Kuomintang', 'Republic of China', 'China'], // why: 'China' is in the data 1945-1950 only, the Republic
  prc: ['Chinese Communists', "People's Republic of China"],
  liao: ['Liao Dynasty'],
  western_xia: ['Xia', 'Western Xia'],
  tibet: ['Tibetan Empire', 'Tibet'],
  japan: ['Yamato', 'Asuka Japan', 'Nara Japan', 'Heian Japan', 'Kamakura Shogunate', 'Ashikaga Shogunate',
    'Warring States Japan', 'Tokugawa Shogunate', 'Japan (Warring States)', 'Empire of Japan'],
  ryukyu: ['Ryukyu Kingdom'],
  korea: ['Unified Silla', 'Goryeo', 'Korea', 'Joseon', 'Korean Empire'],
  goguryeo: ['Goguryeo'],
  // South and Southeast Asia
  maurya: ['Maurya Empire', 'Mauryan Empire'],
  satavahana: ['Satavahana Dynasty', 'Satavahanihara'],
  gupta: ['Gupta Empire'],
  chola: ['Early Cholas', 'Chola', 'Cholas', 'Chola Empire'],
  delhi: ['Sultanate of Delhi', 'Delhi Sultanate', 'Mamluk Dynasty', 'Khalji Dynasty', 'Tughlaq Dynasty',
    'Sayyid Dynasty', 'Lodi Dynasty'],
  bahmani: ['Bahmani Sultanate'],
  vijayanagara: ['Vijayanagara', 'Vijayanagara Empire'],
  bengal: ['Sultanate of Bengal', 'Bengal', 'Nawabs of Bengal'],
  mughal: ['Mughal Empire'],
  maratha: ['Maratha Empire', 'Maratha Confederacy', 'Thanjavur Maratha Kingdom'],
  sikh: ['Sikhs', 'Sikh Confederacy', 'Sikh Empire'],
  mysore: ['Kingdom of Mysore', 'Mysore', 'Mysore (Indian princely state)'],
  hyderabad: ['Hyderabad State'],
  nepal: ['Nepal'],
  bhutan: ['Kingdom of Bhutan'],
  srilanka: ['Kandy', 'Ceylon'],
  khmer: ['Khmer Empire'],
  siam: ['Sukhothai Kingdom', 'Sukhothai', 'Ayutthaya Kingdom', 'Ayutthaya', 'Rattanakosin Kingdom', 'Siam'],
  lan_xang: ['Lan Xang', 'Kingdom of Luang Phrabang'],
  lan_na: ['Lan Na Kingdom', 'Lan Na'],
  champa: ['Champa'],
  srivijaya: ['Srivijaya', 'Srivijaya Empire'],
  majapahit: ['Majapahit'],
  mataram: ['Mataram', 'Mataram Kingdom', 'Mataram Sultanate'],
  aceh: ['Aceh', 'Sultanate of Aceh'],
  malacca: ['Malacca', 'Sultanate of Malacca'],
  brunei: ['Brunei'],
  // Africa
  kush: ['Kingdom of Kush'],
  aksum: ['Kingdom of Axum', 'Axum', 'Ethiopian Empire', 'Ethiopia'],
  makuria: ['Makuria', 'Makuria Kingdom', 'Makkura'],
  ghana_empire: ['Empire of Ghana', 'Ghana Empire'],
  mali: ['Mali Empire', 'Mali'],
  songhai: ['Songhai Empire', 'Songhai'],
  kanem: ['Kanem', 'Empire of Kanem', 'Kanem-Bornu', 'Bornu Empire'],
  hausa: ['Hausa States'],
  sokoto: ['Sokoto Caliphate'],
  mossi: ['Mossi States'],
  oyo: ['Oyo', 'Oyo Empire'],
  benin: ['Benin'],
  dahomey: ['Dahomey'],
  ashanti: ['Asante', 'Ashanti Empire'],
  kongo: ['Kingdom of Kongo'],
  great_zimbabwe: ['Great Zimbabwe'],
  zulu: ['Zulu', 'Zululand'],
  funj: ['Funj', 'Funj Sultanate'],
  darfur: ['Darfur', 'Sultanate of Darfur'],
  wadai: ['Wadai', 'Wadai Empire'],
  merina: ['Merina Kingdom'],
  zanzibar: ['Zanzibar', 'Sultanate of Zanzibar', 'Sultinate of Zanzibar'],
  transvaal: ['Transvaal', 'South African Republic', 'Orange Free State'],
  south_africa: ['Union of South Africa', 'South Africa'],
  liberia: ['Republic of Liberia'],
  gabon: ['Gabon'],
  cameroon: ['Republic of Cameroon'],
  ghana: ['Ghana'],
  // The Americas
  usa: ['United States of America', 'United States', 'USA'], // why: 'USA' is the ruler of the zones of 1945-1958
  csa: ['Confederate States of America'],
  canada: ['Canada'],
  mexico: ['Mexicans', 'First Mexican Empire', 'Federated Republic of Mexico', 'Centralist Mexico',
    'Second Mexican Empire', 'Mexico'],
  brazil: ['Empire of Brazil', 'Brazilian Republic', 'Unitary State of Brazil', 'Federated Republic of Brazil',
    'Republic of Brazil'],
  argentina: ['Río de la Plata', 'Argentine Confederation', 'Argentine Republic'],
  colombia: ['New Granada', 'Republic of New Granada', 'Granadine Confederation', 'United States of Colombia',
    'Republic of Colombia'],
  peru: ['Republic of Peru'],
  chile: ['Republic of Chile', 'Chile'],
  venezuela: ['Republic of Venezuela', 'Venezuela'],
  bolivia: ['Bolivia'],
  cuba: ['Republic of Cuba'],
  haiti: ['Haiti', 'Empire of Haiti'],
  hawaii: ['Kō Hawaiʻi Paeʻāina (Hawaiian Kingdom)', "Republic of Hawai'i", 'Kingdom of Hawaii'],
  aztec: ['Tenochtitlan', 'Aztec Triple Alliance', 'Mexihcah (Triple Alliance)', 'Aztec Empire', 'Nahua (Mexico)',
    'Nahua ( Morelos, Puebla, Tlaxcala, Veracruz, Hidalgo, San Luis Potosi)', 'Nahua (Guerrero)', 'Hñähñu (Otomí)',
    'Matlatzinco/Tlahuica/Ocuiltec', 'Matlatzinco/matlatzinteca', 'Mazahua', 'Ngi-iva (Popoloca)', 'Cuitlatec',
    'Runixa Ngiigua (Chocho)', 'Chontal de Guerrero – Tuxteco', 'Tepehua', 'Totonac', 'Totonaco', 'Cuicuilco',
    "Me̱'pha̱a̱ (Tlapaneco)"],
  tarascan: ['Michoacán', 'P’urhépecha'],
  mixtec: ['Mixtec Empire', 'Ñuu Savi (Mixtecapan)'],
  zapotec: ['Zapotec', 'Zapotec Civilization', 'Zapotec Empire', "Ben 'Zaa/Binnizá/Mén Diiste/Bene Xhon (Zapoteco)"],
  maya: ['Maya chiefdoms and states', 'Mayan City-States', 'Maya city-states', 'Later Mayan City-States',
    'Maya Yucateco', 'Yoko T’aan (Chontal)', 'Mayas', 'Itza Mayans'],
  chimu: ['Chimú Empire', 'Chimú'],
  inca: ['Quechua', 'Uru', 'Chichas', 'Wari', 'Diaguita', 'Aymara', 'Huarpe', 'Kolla-Atacameño', 'Kolla', 'Chango',
    'Lickanantay', 'Lipi', 'Chankas', 'Kichwa', 'Karanka', 'Qhara Qhara', 'Pakajaqi', 'Killaka Asanajaqi',
    'Huancas', 'Sura', 'Kallawaya', 'Charka', 'Kañari', 'Tastil', 'Huaylas', 'Omaguaca', 'Tilian', 'Paltas',
    'Wisijsa', 'Ocloya', 'Puruwá', 'Toara', 'Panzaleo', 'Caxas', 'Kitu Kara', 'Calvas', 'Waranka', 'Ayahuacas',
    "Q'ero", 'Malacatos', 'Jaqaru', 'Chopcca', 'Chaparra', 'Saraguro', 'Garrochambas', 'Amboca', 'Kanas',
    'Kisapincha', 'Tomabela', 'Salasaka', 'Chibuleo', 'Inca Empire'],
  wari: ['Huari Empire'],
  tiwanaku: ['Tiahuanaco Empire'],
  iroquois: ['Ho-de-no-sau-nee-ga (Haudenosaunee)', 'Kanienʼkehá꞉ka (Mohawk)', "Onʌyote'a•ka (Oneida)",
    "Onöndowa'ga:' (Seneca)", 'Onundagaonoga (Onondaga)', 'Odǫhwęja:deˀ (Cayuga)', 'Haudenosaunee', 'Iroquois'],
  // Late additions
  malawi: ['Malawi'],
};

/** Border name -> lineage id. */
const LINEAGE_OF = Object.fromEntries(Object.entries(LINEAGE_NAMES).flatMap(([id, ns]) => ns.map((n) => [n, id])));

/** Border `ruler` -> lineage id: the parts of a lineage's realm take its colour. @type {Record<string, string>} */
export const RULER_LINEAGE = { ...LINEAGE_OF };

/** Border `name` -> lineage id. @type {Record<string, string>} */
export const NAME_LINEAGE = { ...LINEAGE_OF };

/** Colours for names without an identity: mid-strong tints (CIE L 50-74, chroma 26-42) that read on all
 *  the era papers; every pair is at least ΔE00 10 apart (farthest-point choice over an LCh grid). */
export const COMPUTED = [
  '#a3666f', '#f49eaa', '#cf7069', '#f7a17e', '#b18167', '#a26b35',
  '#dcae6a', '#a48850', '#767c2f', '#a3a374', '#43854b', '#82c687',
  '#0d8676', '#19b49f', '#4297a1', '#4bc6d4', '#0080ab', '#42a9ea',
  '#5b8dd4', '#9fb5f3', '#6d70b8', '#9a82ad', '#e69edd', '#ad5b8e',
];

/** Identity pairs ('a / b', a < b) that touch with close colours, accepted because both are famous. */
export const ACCEPTED_CLOSE = {
  'Denmark / Kingdom of Norway': 'Dannebrog red and Norwegian flag red; they touch in one snapshot only',
  'Denmark / Germany (UK)': 'Dannebrog red and British red (British zone of Germany, 1945-1949): both famous', // why: the zone takes its ruler's colour
  "Hong Kong / People's Republic of China": 'British red (colony) and Chinese red: both famous; ΔE00 10.9, near the limit',
  'Hungary / USSR': 'Hungarian green and Russian green, both modern colours of the today map; they touch in the Soviet years only',
  'Hungary / Union of Soviet Socialist Republics': 'Hungarian green and Russian green (the USSR of 1991): both modern colours of the today map; one snapshot only',
  'Germany (France) / Germany (USA)': 'bleu de France and American blue (the French and American zones of Germany, 1945-1950): both famous', // why: each zone takes its ruler's colour
  'Czechoslovakia / Germany (USA)': 'Czech blue and American blue (the American zone of Germany, 1945-1950): both modern colours of the today map',
  'First French colonial empire / United States of America': 'bleu de France (the French colonial empire of 1805-1814, Louisiana) and American blue: both famous',
  'French Louisiana / United States of America': 'bleu de France (French Louisiana, 1800-1803) and American blue: both famous',
  'Luisiana / United States of America': 'bleu de France (Louisiana under France in the data) and American blue: both famous',
  'New France / United States of America': 'bleu de France (New France under the Kingdom of France) and American blue: both famous',
  'Quebec / United States of America': 'bleu de France (Quebec under France in the data) and American blue: both famous',
  'Empire of Brazil / Viceroyalty of New Granada': 'Brazilian yellow and Castilian gold (the viceroyalty under Spain in the data): both famous',
  'Empire of Brazil / Viceroyalty of Peru': 'Brazilian yellow and Castilian gold (the viceroyalty under Spain in the data): both famous',
  'Canada / Dominion of Newfoundland': 'Canadian red and British red (Newfoundland under the United Kingdom): both famous',
  'Mesopotamia (GB) / Republic of Turkey': 'Turkish red and British red (the Mesopotamia mandate); they touch in two snapshots only',
};

/** 32-bit FNV-1a hash of a string (UTF-16 code units). */
export function fnv1a(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Palette slot of a computed key: its repair, else its hash slot. */
const computedIndex = (key) => (Object.hasOwn(REPAIRS, key) ? REPAIRS[key] : fnv1a(key) % COMPUTED.length);

/** Computed colour of a key (ruler, else name). */
export const computedColour = (key) => COMPUTED[computedIndex(key)];

/** True for a border name (or ruler) that is a people, not a state. */
export const isPeople = (name) => PEOPLES.has(name);

/** True for an area without a state, which gets no identity colour: its ruler is a people, or its name is a
 *  people and it has no other ruler. A people under a state ruler (a colony) is that state's land. */
export function isPeopleArea({ name, ruler }) {
  const r = ruler || null;
  if (r && isPeople(r)) return true;
  return isPeople(name) && (!r || r === name);
}

/** The top COUNTRIES key of a name (through `parent`), or null when the name has no usable entry. */
function modernStateOf(name) {
  if (!name || !Object.hasOwn(COUNTRIES, name) || COUNTRIES[name].disputed) return null;
  return COUNTRIES[name].parent ? modernStateOf(COUNTRIES[name].parent) : name;
}

/** The colour of a lineage: its own, or its modern state's. */
export const lineageColour = (id) => (LINEAGES[id].modern ? countryOf(LINEAGES[id].modern).colour : LINEAGES[id].colour);

/** Colour and colour source of a lineage. */
function lineage(id) {
  const l = LINEAGES[id];
  if (l.modern) return { colour: countryOf(l.modern).colour, lineage: id, source: `country:${modernStateOf(l.modern)}` };
  return { colour: l.colour, lineage: id, source: `lineage:${id}` };
}

/** Colour and colour source of a modern-table name (not disputed). */
const modern = (key) => ({ colour: countryOf(key).colour, lineage: null, source: `country:${modernStateOf(key)}` });

/** { colour, lineage, source } of an area, or null for a people or unclaimed land. `source` names where the colour comes
 *  from (one lineage, one modern state or one computed key): areas with one source share one colour. */
function resolve({ name, ruler }) {
  if (isPeopleArea({ name, ruler })) return null;
  const r = ruler || null;
  // why: unclaimed land in the border files has neither name nor ruler (`c` null): no state, no colour
  if (!name && !r) return null;
  if (r && Object.hasOwn(RULER_LINEAGE, r)) return lineage(RULER_LINEAGE[r]);
  if (r && r !== name && modernStateOf(r)) return modern(r);
  if (Object.hasOwn(NAME_LINEAGE, name)) return lineage(NAME_LINEAGE[name]);
  if (modernStateOf(name)) return modern(name);
  const key = r ?? name;
  return { colour: computedColour(key), lineage: null, source: `computed:${key}` };
}

/** Identity colour of a border area by its `name` and `ruler`: { colour, lineage } or null for a people. */
export function identityOf(area) {
  const r = resolve(area);
  return r && { colour: r.colour, lineage: r.lineage };
}

/** Where an area's colour comes from ('lineage:<id>', 'country:<modern state>', 'computed:<key>'), or
 *  null for a people. */
export function identitySourceOf(area) {
  return resolve(area)?.source ?? null;
}

/** Mix of two '#rrggbb' colours: `t` = 0 gives `a`, 1 gives `b` (each sRGB channel mixed linearly, rounded). */
export function mixHex(a, b, t) {
  const channel = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  let out = '#';
  for (let i = 0; i < 3; i++) {
    const v = Math.round(channel(a, i) * (1 - t) + channel(b, i) * t);
    out += v.toString(16).padStart(2, '0');
  }
  return out;
}

/** Most steps toward the ink that eraTone takes to lift a colour off the paper. */
const TONE_STEPS = 6;

/** Most steps toward the ink that eraTone takes to lift a colour off the sea. */
const SEA_STEPS = 6;

/** CIEDE2000 between `colour` at `opacity` over `paper` and the sea colour. */
const seaDistance = (paper, sea, colour, opacity) => deltaE2000(mixHex(paper, colour, opacity), sea.colour);

/** True when `colour` at `opacity` over `paper` is closer than `sea.minDeltaE` (CIEDE2000) to `sea.colour`. */
const readsAsSea = (paper, sea, colour, opacity) => seaDistance(paper, sea, colour, opacity) < sea.minDeltaE;

/** The opacity of a colour that reads as sea: `sea.strongOpacity`; with `sea.inkDeltaE`, the one of
 *  `sea.opacity(fc)` and `sea.strongOpacity` that stands farther from the sea (a mid blue near the sea's own
 *  lightness comes nearer to the sea at a stronger opacity). */
function strongOpacityOf(paper, sea, colour) {
  if (sea.inkDeltaE === undefined) return sea.strongOpacity;
  const common = sea.opacity(colour);
  return seaDistance(paper, sea, colour, common) > seaDistance(paper, sea, colour, sea.strongOpacity) ? common : sea.strongOpacity;
}

/** The tone function of an era (spec 5a): the identity colour mixed `mix` toward the paper, so that it sits
 *  in the era's paint; then, while it is closer than `minDeltaE` (CIEDE2000) to the paper, 0.1 more toward
 *  the ink (at most 6 steps). The hue stays; a pale colour (the Habsburg cream) gets darker and more golden
 *  on a cream paper instead of fading into it.
 *  `sea` (optional, the sea rule): { colour, opacity(fc), strongOpacity, minDeltaE, inkDeltaE? }. A colour
 *  that, at `opacity(fc)` over the paper, is closer than `minDeltaE` to the sea colour reads as sea: seaOpacity
 *  gives it `strongOpacity`, and while it is still closer than `inkDeltaE` (default `minDeltaE`) to the sea at
 *  that, it goes 0.1 more toward the ink (at most 6 steps). With `inkDeltaE` (lower than `minDeltaE`), more
 *  colours get the strong opacity but fewer take ink steps (each ink step brings the blue states nearer to each
 *  other), and a colour that stands farther from the sea at `opacity(fc)` keeps it (strongOpacityOf).
 *  Only the lightness, the saturation and the opacity change; the hue stays (within 10°, tested). */
export function eraTone({ paper, ink, mix, minDeltaE = 10, sea = null }) {
  const withoutSea = (hex) => {
    let c = mixHex(hex, paper, mix);
    for (let step = 0; step < TONE_STEPS && deltaE2000(c, paper) < minDeltaE; step++) c = mixHex(c, ink, 0.1);
    return c;
  };
  const tone = (hex) => {
    let c = withoutSea(hex);
    if (!sea || !readsAsSea(paper, sea, c, sea.opacity(c))) return c;
    const inkDeltaE = sea.inkDeltaE ?? sea.minDeltaE;
    const tooNear = () => seaDistance(paper, sea, c, strongOpacityOf(paper, sea, c)) < inkDeltaE;
    for (let step = 0; step < SEA_STEPS && tooNear(); step++) c = mixHex(c, ink, 0.1);
    return c;
  };
  // The tone without the sea rule, for the tests (what the rule changes).
  return Object.assign(tone, { withoutSea });
}

/** The areaOpacity of an era with the sea rule of eraTone: the strong opacity (strongOpacityOf) for a toned
 *  colour that reads as sea at `sea.opacity(fc)`, else `sea.opacity(fc)`. A colour that the ink steps took off
 *  the sea keeps `sea.opacity(fc)` only when it no longer reads as sea at it, so no fill is closer than
 *  `sea.inkDeltaE` (default `sea.minDeltaE`) to the sea at its opacity (unless the steps run out; the unit test
 *  checks every colour). */
export function seaOpacity(paper, sea) {
  return (fc) => (readsAsSea(paper, sea, fc, sea.opacity(fc)) ? strongOpacityOf(paper, sea, fc) : sea.opacity(fc));
}

/** Identity colour of a border area as a lowercase hex (the `ic` key), or null for a people or unclaimed land. */
export const identityColourOf = (area) => identityOf(area)?.colour.toLowerCase() ?? null;

/** Every colour `identityOf` can give, as sorted unique lowercase hex: the lineage colours, the modern table
 *  colours and the computed colours (repairs only pick a computed slot). The `ic` match expressions list it. */
export function identityPalette() {
  const all = [
    ...Object.keys(LINEAGES).map(lineageColour),
    ...Object.keys(COUNTRIES).map((k) => countryOf(k).colour),
    ...COMPUTED,
  ];
  return [...new Set(all.filter(Boolean).map((c) => c.toLowerCase()))].sort();
}

/** Hash of the palette as 8 hex digits: the tiles name the palette they were built with (stale-tile check). */
export const paletteHash = () => fnv1a(identityPalette().join(',')).toString(16).padStart(8, '0');

/** A `match` on `ic` that gives `value(hex)` for each palette colour, else `fallback`. */
const byKey = (value, fallback) => ['match', ['get', 'ic'], ...identityPalette().flatMap((h) => [h, value(h)]), fallback];

/** Paint per def: def -> { colour, band, opacity, has }. */
const paints = new WeakMap();

/** The era's paint expressions on the identity key `ic`, which give the same values for a colour as the era's
 *  `tone`, `areaOpacity` and a band `BAND_INK` toward the ink (the values `paintAreas` once wrote into each
 *  feature). `has` is the filter of the areas with an identity. Cached per def. */
export function identityPaint(def) {
  if (paints.has(def)) return paints.get(def);
  const paint = {
    colour: byKey((h) => def.tone(h), def.palette.ink),
    band: byKey((h) => mixHex(def.tone(h), def.palette.ink, BAND_INK), def.palette.ink),
    opacity: byKey((h) => def.areaOpacity(def.tone(h)), 0),
    has: ['has', 'ic'],
  };
  paints.set(def, paint);
  return paint;
}

/** Part of an area's border band toward the ink. */
const BAND_INK = 0.3;

/** Marked area collections: collection -> result. */
const marked = new WeakMap();

/** The border areas collection with `ic` (the identity colour key) on each area that has an identity; peoples
 *  and unclaimed land get none. The input is never changed (it is the border store's cached file); the result
 *  is cached per collection. Era-independent: the era styles tone `ic` themselves.
 *  why: stands in for the tiles until they carry `ic` (Plan K task 3); removed when the app loads tiles. */
export function markIdentity(collection) {
  if (marked.has(collection)) return marked.get(collection);
  const features = collection.features.map((f) => {
    const ic = identityColourOf(f.properties);
    return ic ? { ...f, properties: { ...f.properties, ic } } : f;
  });
  const result = { ...collection, features };
  marked.set(collection, result);
  return result;
}
