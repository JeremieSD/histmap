// Country table for the "today" strategy map (Plan H, spec 2 and 5): for each border `name` of the
// 2000+ snapshots, the state's short local name (plain Latin letters), its short English name and its
// identity colour. Wrong or odd source names are corrected here; the border data does not change.
// An entry with `parent` takes the parent's colour, and its names when it gives none of its own
// (overseas parts, other names of the same state over the years).
// Colours: famous associations (flag, national team, strategy-game convention) win; when two touching
// states are too close (CIEDE2000 below MIN_NEIGHBOUR_DELTA_E, checked in test/unit/countries.test.js
// on the 2024 neighbours), the less famous one moves, and its comment says so.
// A `part` entry (with `parent`) is an overseas part or exclave of its parent: it takes the parent's
// colour, but no name on the map (the parent's name would show far from the state, "Nederland" on the
// coast of Venezuela); other `parent` entries are other names of the whole state (Iraq, Taliban) and
// keep their name.
// A `disputed` entry is an area whose source name does not identify one state: it gets no name on the
// map and no hover text, and the muted DISPUTED_COLOUR; the neighbour check leaves it out.

/** Colour of a border name that is not in the table. */
export const DEFAULT_COLOUR = '#a89f8a';
/** Least CIEDE2000 colour difference between two touching states. */
export const MIN_NEIGHBOUR_DELTA_E = 12;
/** Colour of a disputed area: a muted grey that reads as contested ground. */
export const DISPUTED_COLOUR = '#9a9690';

/** @type {Record<string, { local?: string, en?: string, colour?: string, parent?: string, part?: boolean, disputed?: boolean }>} */
export const COUNTRIES = {
  // Europe
  France: { local: 'France', en: 'France', colour: '#2a5db0' }, // why: bleu de France, Les Bleus, strategy-game blue
  'United Kingdom': { local: 'United Kingdom', en: 'United Kingdom', colour: '#c8102e' }, // why: British red (redcoats, strategy-game red)
  'British Overseas Territories': { parent: 'United Kingdom', part: true },
  'Commonwealth of Nations': { parent: 'United Kingdom' }, // ruler of the overseas territories
  'Turks and Caicos Islands': { local: 'Turks and Caicos', en: 'Turks and Caicos', parent: 'United Kingdom' },
  Anguilla: { local: 'Anguilla', en: 'Anguilla', parent: 'United Kingdom' },
  Montserrat: { local: 'Montserrat', en: 'Montserrat', parent: 'United Kingdom' },
  'Éire': { local: 'Eire', en: 'Ireland', colour: '#169b62' }, // why: Irish green
  Netherlands: { local: 'Nederland', en: 'Netherlands', colour: '#f47b20' }, // why: Oranje
  'Netherlands Antilles': { parent: 'Netherlands', part: true }, // small islands; the colour of the Netherlands
  'Kingdom of Belgium': { local: 'Belgique', en: 'Belgium', colour: '#e30613' }, // why: Red Devils
  Luxembourg: { local: 'Letzebuerg', en: 'Luxembourg', colour: '#6cb4e4' }, // why: flag light blue
  'Federated Republic of Germany': { local: 'Deutschland', en: 'Germany', colour: '#5d6670' }, // why: Prussian grey, black of the flag and the team shirt trim
  'Swiss Confederation': { local: 'Schweiz', en: 'Switzerland', colour: '#d52b1e' }, // why: Swiss red
  'Second Republic of Austria': { local: 'Osterreich', en: 'Austria', colour: '#ece6da' }, // why: Habsburg white of strategy games (red is Switzerland's)
  'Republic of Italy': { local: 'Italia', en: 'Italy', colour: '#2e8b57' }, // why: strategy-game green, flag green (Azzurri blue is France's next door)
  'Kingdom of Spain': { local: 'Espana', en: 'Spain', colour: '#e3b505' }, // why: Castilian gold, flag yellow
  Portugal: { local: 'Portugal', en: 'Portugal', colour: '#a6192e' }, // why: flag and team red
  'Principality of Andorra': { local: 'Andorra', en: 'Andorra', colour: '#d50032' }, // why: flag red (blue is France's)
  'Principality of Monaco': { local: 'Monaco', en: 'Monaco', colour: '#ce1126' }, // why: flag red
  Malta: { local: 'Malta', en: 'Malta', colour: '#cf142b' }, // why: flag red
  Denmark: { local: 'Danmark', en: 'Denmark', colour: '#c60c30' }, // why: Dannebrog red
  'Kingdom of Sweden': { local: 'Sverige', en: 'Sweden', colour: '#006aa7' }, // why: flag blue (with yellow)
  'Kingdom of Norway': { local: 'Norge', en: 'Norway', colour: '#ba0c2f' }, // why: flag red
  'Republic of Finland': { local: 'Suomi', en: 'Finland', colour: '#e8eef6' }, // why: snow white of the flag (blue is Sweden's)
  'Republic of Iceland': { local: 'Island', en: 'Iceland', colour: '#02529c' }, // why: flag blue
  'Republic of Estonia': { local: 'Eesti', en: 'Estonia', colour: '#0072ce' }, // why: flag blue
  'Republic of Latvia': { local: 'Latvija', en: 'Latvia', colour: '#9e3039' }, // why: Latvian carmine
  'Republic of Lithuania': { local: 'Lietuva', en: 'Lithuania', colour: '#fdb913' }, // why: flag yellow
  'Republic of Poland': { local: 'Polska', en: 'Poland', colour: '#dc143c' }, // why: flag and team red
  'Czech Republic': { local: 'Cesko', en: 'Czechia', colour: '#11457e' }, // why: flag blue
  Slovakia: { local: 'Slovensko', en: 'Slovakia', colour: '#7fb2e5' }, // why: flag light blue (dark blue is Czechia's)
  Hungary: { local: 'Magyarorszag', en: 'Hungary', colour: '#477050' }, // why: flag green
  'Republic of Slovenia': { local: 'Slovenija', en: 'Slovenia', colour: '#9ccb5a' }, // why: team green, lighter than Hungary
  'Republic of Croatia': { local: 'Hrvatska', en: 'Croatia', colour: '#e05050' }, // why: checker red
  'Bosnia and Herzegovina': { local: 'Bosna i Hercegovina', en: 'Bosnia and Herzegovina', colour: '#f4c430' }, // why: flag yellow
  'Republic of Serbia': { local: 'Srbija', en: 'Serbia', colour: '#3b5aa0' }, // why: flag blue (red is Croatia's)
  // Only in the 2000 snapshot, when the state was still FR Yugoslavia (renamed in 2003).
  'Serbia-Montenegro': { local: 'Jugoslavija', en: 'Yugoslavia', colour: '#3b5aa0' }, // why: same as Serbia
  Montenegro: { local: 'Crna Gora', en: 'Montenegro', colour: '#a02020' }, // why: flag red
  Kosovo: { local: 'Kosova', en: 'Kosovo', colour: '#d0a020' }, // why: flag gold map
  'Republic of Albania': { local: 'Shqiperia', en: 'Albania', colour: '#3c3c3c' }, // why: black eagle (red is Montenegro's)
  'Former Yugoslav Republic of Macedonia': { local: 'Severna Makedonija', en: 'North Macedonia', colour: '#f8e000' }, // why: flag sun yellow
  'Third Hellenic Republic': { local: 'Ellada', en: 'Greece', colour: '#4fa3e0' }, // why: Greek light blue
  'Republic of Bulgaria': { local: 'Balgariya', en: 'Bulgaria', colour: '#2a8a4a' }, // why: flag green
  Romania: { local: 'Romania', en: 'Romania', colour: '#fcd116' }, // why: team yellow
  'Republic of Moldova': { local: 'Moldova', en: 'Moldova', colour: '#2b8c8c' }, // why: teal (flag blue and yellow are Ukraine's and Romania's)
  // The source name covers Transnistria and South Ossetia, two different areas.
  'Russian-occupied territories': { disputed: true },
  Ukraine: { local: 'Ukraina', en: 'Ukraine', colour: '#2f6fc2' }, // why: flag blue
  'Republic of Belarus': { local: 'Belarus', en: 'Belarus', colour: '#4aa657' }, // why: flag green (red is Poland's and Latvia's)
  'Russian Federation': { local: 'Rossiya', en: 'Russia', colour: '#3e6b48' }, // why: strategy-game Russian green
  'Chechen Republic': { local: 'Ichkeria', en: 'Ichkeria', colour: '#6a8f3a' }, // why: Ichkerian green
  'Republic of Cyprus': { local: 'Kypros', en: 'Cyprus', colour: '#d57800' }, // why: copper of the flag
  'Turkish Republic of Northern Cyprus': { local: 'Kuzey Kibris', en: 'Northern Cyprus', colour: '#e8b8b8' }, // why: pale red of the flag
  // Caucasus and Middle East
  Georgia: { local: 'Sakartvelo', en: 'Georgia', colour: '#e8e0e0' }, // why: white flag with red cross
  'Republic of Armenia': { local: 'Hayastan', en: 'Armenia', colour: '#f2a800' }, // why: flag apricot
  'Republic of Azerbaijan': { local: 'Azerbaycan', en: 'Azerbaijan', colour: '#00b5e2' }, // why: flag blue
  'Republic of Turkey': { local: 'Turkiye', en: 'Turkey', colour: '#e30a17' }, // why: Turkish red
  Syria: { local: 'Suriya', en: 'Syria', colour: '#8c6f4e' }, // why: no famous colour; earth brown
  // A wrong source label over north and east Syria (several different holders).
  Mujahideen: { disputed: true },
  Lebanon: { local: 'Lubnan', en: 'Lebanon', colour: '#00a651' }, // why: cedar green
  'State of Israel': { local: 'Yisrael', en: 'Israel', colour: '#0038b8' }, // why: flag blue
  'Gaza/Hamas': { local: 'Filastin', en: 'Palestine', colour: '#4c9a2a' }, // why: flag green
  'Kingdom of Jordan': { local: 'Al-Urdun', en: 'Jordan', colour: '#c8102e' }, // why: flag red
  'Republic of Iraq': { local: 'Al-Iraq', en: 'Iraq', colour: '#b28c40' }, // why: Mesopotamian sand gold
  Iraq: { parent: 'Republic of Iraq' },
  'Iraqi Republic': { parent: 'Republic of Iraq' },
  'Kingdom of Saudi Arabia': { local: 'As-Saudiyya', en: 'Saudi Arabia', colour: '#006c35' }, // why: flag green
  Kuwait: { local: 'Al-Kuwayt', en: 'Kuwait', colour: '#1f6fbf' }, // why: team blue (green is Saudi Arabia's)
  'Kingdom of Bahrain': { local: 'Al-Bahrayn', en: 'Bahrain', colour: '#ce1126' }, // why: flag red
  'State of Qatar': { local: 'Qatar', en: 'Qatar', colour: '#8a1538' }, // why: Qatar maroon
  'United Arab Emirates': { local: 'Al-Imarat', en: 'United Arab Emirates', colour: '#c8a050' }, // why: desert gold (green is Saudi Arabia's)
  'Sultanate of Oman': { local: 'Uman', en: 'Oman', colour: '#db161b' }, // why: flag red
  'Republic of Yemen': { local: 'Al-Yaman', en: 'Yemen', colour: '#4a4a4a' }, // why: flag black
  'Islamic Republic of Iran': { local: 'Iran', en: 'Iran', colour: '#239f40' }, // why: flag green, Persian green
  // Central and South Asia
  Afghanistan: { local: 'Afghanistan', en: 'Afghanistan', colour: '#8a3324' }, // why: flag red and black
  Taliban: { parent: 'Afghanistan' }, // the state is Afghanistan, whoever rules it
  Turkmenistan: { local: 'Turkmenistan', en: 'Turkmenistan', colour: '#e0d4b8' }, // why: white crescent of the flag (green is Iran's)
  'Republic of Uzbekistan': { local: "O'zbekiston", en: 'Uzbekistan', colour: '#1eb53a' }, // why: flag green (blue is Kazakhstan's)
  Kazakhstan: { local: 'Qazaqstan', en: 'Kazakhstan', colour: '#00afca' }, // why: flag sky blue
  Kyrgyzstan: { local: 'Kyrgyzstan', en: 'Kyrgyzstan', colour: '#ffbf00' }, // why: sun gold of the flag (red is China's)
  'Republic of Tajikistan': { local: 'Tojikiston', en: 'Tajikistan', colour: '#f2efe6' }, // why: flag white (gold is Kyrgyzstan's)
  'Islamic Republic of Pakistan': { local: 'Pakistan', en: 'Pakistan', colour: '#115740' }, // why: flag dark green
  'Republic of India': { local: 'Bharat', en: 'India', colour: '#ff9933' }, // why: saffron
  Nepal: { local: 'Nepal', en: 'Nepal', colour: '#003893' }, // why: flag blue border (crimson is too close to China's red)
  'Kingdom of Bhutan': { local: 'Druk Yul', en: 'Bhutan', colour: '#ffd520' }, // why: flag yellow
  "People's Republic of Bangladesh": { local: 'Bangladesh', en: 'Bangladesh', colour: '#f42a41' }, // why: red disc of the flag (green is Pakistan's)
  'Sri Lanka': { local: 'Sri Lanka', en: 'Sri Lanka', colour: '#8d153a' }, // why: flag maroon
  // East and South-East Asia
  "People's Republic of China": { local: 'Zhongguo', en: 'China', colour: '#de2910' }, // why: Chinese red
  'Republic of China': { local: 'Taiwan', en: 'Taiwan', colour: '#000095' }, // why: flag blue
  Mongolia: { local: 'Mongol Uls', en: 'Mongolia', colour: '#0066b3' }, // why: flag blue
  "Democratic People's Republic of Korea": { local: 'Choson', en: 'North Korea', colour: '#024fa2' }, // why: flag blue
  'Republic of Korea': { local: 'Hanguk', en: 'South Korea', colour: '#e8e8f0' }, // why: flag white
  Japan: { local: 'Nihon', en: 'Japan', colour: '#bc002d' }, // why: hinomaru red
  'Union of Myanmar': { local: 'Myanma', en: 'Myanmar', colour: '#fecb00' }, // why: flag yellow
  'Kingdom of Thailand': { local: 'Prathet Thai', en: 'Thailand', colour: '#2d2a4a' }, // why: flag navy
  'Communist Laos': { local: 'Lao', en: 'Laos', colour: '#4a9a6a' }, // why: jungle green (flag red is China's and Vietnam's, flag blue is Cambodia's)
  'Kingdom of Cambodia': { local: 'Kampuchea', en: 'Cambodia', colour: '#032ea1' }, // why: flag blue
  'Socialist Republic of Vietnam': { local: 'Viet Nam', en: 'Vietnam', colour: '#ffcd00' }, // why: gold star of the flag (red is China's)
  Malaysia: { local: 'Malaysia', en: 'Malaysia', colour: '#010066' }, // why: flag navy
  'Republic of Singapore': { local: 'Singapura', en: 'Singapore', colour: '#ef3340' }, // why: flag red
  'Sultanate of Brunei': { local: 'Brunei', en: 'Brunei', colour: '#f7e017' }, // why: flag yellow
  'Republic of Indonesia': { local: 'Indonesia', en: 'Indonesia', colour: '#ce1126' }, // why: Merah Putih red
  'East Timor': { local: 'Timor-Leste', en: 'East Timor', colour: '#ffc726' }, // why: flag yellow
  'Republic of the Philippines': { local: 'Pilipinas', en: 'Philippines', colour: '#0038a8' }, // why: flag blue
  // Oceania
  'Commonwealth of Australia': { local: 'Australia', en: 'Australia', colour: '#f2b632' }, // why: green and gold, gold shirts
  'New Zealand': { local: 'New Zealand', en: 'New Zealand', colour: '#33363b' }, // why: All Blacks
  Niue: { local: 'Niue', en: 'Niue', parent: 'New Zealand' },
  'Papua New Guinea': { local: 'Papua Niugini', en: 'Papua New Guinea', colour: '#2e2e2e' }, // why: flag black (red is Indonesia's, gold is Australia's)
  'Solomon Islands': { local: 'Solomon Islands', en: 'Solomon Islands', colour: '#0051ba' }, // why: flag blue
  Vanuatu: { local: 'Vanuatu', en: 'Vanuatu', colour: '#009543' }, // why: flag green
  'Republic of Fiji': { local: 'Fiji', en: 'Fiji', colour: '#68bfe5' }, // why: flag light blue
  Samoa: { local: 'Samoa', en: 'Samoa', colour: '#ce1126' }, // why: flag red
  'American Samoa': { local: 'Amerika Samoa', en: 'American Samoa', parent: 'United States' },
  Tonga: { local: 'Tonga', en: 'Tonga', colour: '#c10000' }, // why: flag red
  Palau: { local: 'Belau', en: 'Palau', colour: '#4aadd6' }, // why: flag blue
  Micronesia: { local: 'Micronesia', en: 'Micronesia', colour: '#75b2dd' }, // why: flag blue
  'Wallis and Futuna Islands': { local: 'Wallis-et-Futuna', en: 'Wallis and Futuna', parent: 'France' },
  // North America and the Caribbean
  'United States': { local: 'United States', en: 'United States', colour: '#3c5aa6' }, // why: Old Glory blue
  'Puerto Rico': { local: 'Puerto Rico', en: 'Puerto Rico', parent: 'United States' },
  Canada: { local: 'Canada', en: 'Canada', colour: '#d52b1e' }, // why: maple red
  Mexico: { local: 'Mexico', en: 'Mexico', colour: '#006847' }, // why: El Tri green
  Guatemala: { local: 'Guatemala', en: 'Guatemala', colour: '#4997d0' }, // why: flag sky blue
  Belize: { local: 'Belize', en: 'Belize', colour: '#ce1126' }, // why: flag red stripes
  Honduras: { local: 'Honduras', en: 'Honduras', colour: '#18c3df' }, // why: flag turquoise
  'Republic of El Salvador': { local: 'El Salvador', en: 'El Salvador', colour: '#0f47af' }, // why: flag blue
  'Republic of Nicaragua': { local: 'Nicaragua', en: 'Nicaragua', colour: '#3a8fd8' }, // why: flag blue
  'Republic of Costa Rica': { local: 'Costa Rica', en: 'Costa Rica', colour: '#ce1126' }, // why: team red
  'Republic of Panama': { local: 'Panama', en: 'Panama', colour: '#e8e8e8' }, // why: flag white quarters
  'Communist Cuba': { local: 'Cuba', en: 'Cuba', colour: '#cf142b' }, // why: flag red
  'Republic of Haiti': { local: 'Ayiti', en: 'Haiti', colour: '#00209f' }, // why: flag blue
  'Dominican Republic': { local: 'Republica Dominicana', en: 'Dominican Republic', colour: '#ce1126' }, // why: flag red
  Jamaica: { local: 'Jamaica', en: 'Jamaica', colour: '#009b3a' }, // why: flag green
  'Commonwealth of The Bahamas': { local: 'The Bahamas', en: 'The Bahamas', colour: '#00abc9' }, // why: flag aquamarine
  'Republic of Trinidad and Tobago': { local: 'Trinidad and Tobago', en: 'Trinidad and Tobago', colour: '#ce1126' }, // why: flag red
  Barbados: { local: 'Barbados', en: 'Barbados', colour: '#00267f' }, // why: flag blue
  'Antigua and Barbuda': { local: 'Antigua and Barbuda', en: 'Antigua and Barbuda', colour: '#ce1126' }, // why: flag red
  'Commonwealth of Dominica': { local: 'Dominica', en: 'Dominica', colour: '#006b3f' }, // why: flag green
  'Saint Lucia': { local: 'Saint Lucia', en: 'Saint Lucia', colour: '#65cfff' }, // why: flag blue
  'Saint Vincent': { local: 'Saint Vincent', en: 'Saint Vincent', colour: '#009e60' }, // why: flag green
  'Saint Kitts': { parent: 'Saint Kitts and Nevis', part: true },
  'Saint Kitts and Nevis': { local: 'Saint Kitts and Nevis', en: 'Saint Kitts and Nevis', colour: '#009e49' }, // why: flag green
  Grenada: { local: 'Grenada', en: 'Grenada', colour: '#ce1126' }, // why: flag red
  Guadeloupe: { local: 'Guadeloupe', en: 'Guadeloupe', parent: 'France' },
  Martinique: { local: 'Martinique', en: 'Martinique', parent: 'France' },
  'Saint Martin': { local: 'Saint-Martin', en: 'Saint Martin', parent: 'France' },
  'Saint Barthelemy': { local: 'Saint-Barthelemy', en: 'Saint Barthelemy', parent: 'France' },
  // South America
  'Republic of Brazil': { local: 'Brasil', en: 'Brazil', colour: '#f7d117' }, // why: Selecao yellow
  'Argentine Republic': { local: 'Argentina', en: 'Argentina', colour: '#75aadb' }, // why: albiceleste
  'Oriental Republic of Uruguay': { local: 'Uruguay', en: 'Uruguay', colour: '#ece6d6' }, // why: flag white (celeste is Argentina's)
  Paraguay: { local: 'Paraguay', en: 'Paraguay', colour: '#d52b1e' }, // why: flag and team red
  Bolivia: { local: 'Bolivia', en: 'Bolivia', colour: '#3f9a4c' }, // why: team green
  'Republic of Chile': { local: 'Chile', en: 'Chile', colour: '#d52b1e' }, // why: La Roja
  Chile: { parent: 'Republic of Chile' }, // ruler of Rapa Nui
  'Rapa Nui': { local: 'Rapa Nui', en: 'Easter Island', parent: 'Republic of Chile' },
  'Republic of Peru': { local: 'Peru', en: 'Peru', colour: '#f0e8e0' }, // why: white shirt of the team (red is Chile's)
  'Republic of Ecuador': { local: 'Ecuador', en: 'Ecuador', colour: '#ffdd00' }, // why: team yellow
  'Republic of Colombia': { local: 'Colombia', en: 'Colombia', colour: '#003893' }, // why: flag blue (yellow is Brazil's)
  Venezuela: { local: 'Venezuela', en: 'Venezuela', colour: '#7b1e3a' }, // why: vinotinto
  Guyana: { local: 'Guyana', en: 'Guyana', colour: '#009e49' }, // why: flag green
  'Republic of Suriname': { local: 'Suriname', en: 'Suriname', colour: '#b40a2d' }, // why: flag red
  'French Guiana': { local: 'Guyane', en: 'French Guiana', parent: 'France' },
  // Africa
  Morocco: { local: 'Al-Maghrib', en: 'Morocco', colour: '#a8323a' }, // why: flag red
  'Western Sahara': { local: 'As-Sahra al-Gharbiyya', en: 'Western Sahara', colour: '#8f9a5b' }, // why: olive (flag green, black and red are taken nearby)
  "People's Democratic Republic of Algeria": { local: 'Al-Jazair', en: 'Algeria', colour: '#2f8f4e' }, // why: flag green
  'Republic of Tunisia': { local: 'Tunis', en: 'Tunisia', colour: '#e70013' }, // why: flag red
  'State of Libya': { local: 'Libiya', en: 'Libya', colour: '#3a3a3a' }, // why: flag black band
  'Libyan Arab Republic': { parent: 'State of Libya' },
  'Arab Republic of Egypt': { local: 'Misr', en: 'Egypt', colour: '#c09a4a' }, // why: sand gold of the pharaohs
  'Republic of Sudan': { local: 'As-Sudan', en: 'Sudan', colour: '#f0ece4' }, // why: flag white band (red is Kenya's; green is Ethiopia's, black is Libya's)
  'South Sudan': { local: 'South Sudan', en: 'South Sudan', colour: '#0f47af' }, // why: flag blue
  'State of Eritrea': { local: 'Ertra', en: 'Eritrea', colour: '#4189dd' }, // why: flag blue
  Ethiopia: { local: 'Ityopya', en: 'Ethiopia', colour: '#078930' }, // why: flag green
  'Republic of Djibouti': { local: 'Djibouti', en: 'Djibouti', colour: '#6ab2e7' }, // why: flag light blue
  'Federal Republic of Somalia': { local: 'Soomaaliya', en: 'Somalia', colour: '#4189dd' }, // why: flag blue
  'Republic of Kenya': { local: 'Kenya', en: 'Kenya', colour: '#bb0000' }, // why: flag red
  'Republic of Uganda': { local: 'Uganda', en: 'Uganda', colour: '#fcdc04' }, // why: flag yellow
  'Republic of Rwanda': { local: 'Rwanda', en: 'Rwanda', colour: '#00a1de' }, // why: flag blue
  'Republic of Burundi': { local: 'Burundi', en: 'Burundi', colour: '#ce1126' }, // why: flag red
  Tanzania: { local: 'Tanzania', en: 'Tanzania', colour: '#1eb53a' }, // why: flag green
  'Democratic Republic of the Congo': { local: 'RD Congo', en: 'DR Congo', colour: '#007fff' }, // why: flag sky blue
  'Republic of the Congo': { local: 'Congo', en: 'Congo', colour: '#009543' }, // why: flag green
  'Central African Republic': { local: 'Centrafrique', en: 'Central African Republic', colour: '#ffce00' }, // why: flag yellow
  'Republic of Chad': { local: 'Tchad', en: 'Chad', colour: '#002664' }, // why: flag blue
  'Republic of Cameroon': { local: 'Cameroun', en: 'Cameroon', colour: '#ce1126' }, // why: flag red (green is Nigeria's)
  Gabon: { local: 'Gabon', en: 'Gabon', colour: '#3a75c4' }, // why: flag blue
  'Equatorial Guinea': { local: 'Guinea Ecuatorial', en: 'Equatorial Guinea', colour: '#3e9a00' }, // why: flag green (red is Cameroon's, blue is Gabon's)
  "People's Republic of Angola": { local: 'Angola', en: 'Angola', colour: '#cc092f' }, // why: flag red
  'Estado Novo': { parent: "People's Republic of Angola", part: true }, // Cabinda, part of Angola
  Zambia: { local: 'Zambia', en: 'Zambia', colour: '#198a00' }, // why: flag green
  Malawi: { local: 'Malawi', en: 'Malawi', colour: '#ce1126' }, // why: flag red
  Mozambique: { local: 'Mocambique', en: 'Mozambique', colour: '#fce100' }, // why: flag yellow
  'Republic of Zimbabwe': { local: 'Zimbabwe', en: 'Zimbabwe', colour: '#d40000' }, // why: flag red
  'Republic of Botswana': { local: 'Botswana', en: 'Botswana', colour: '#75aadb' }, // why: flag light blue
  Namibia: { local: 'Namibia', en: 'Namibia', colour: '#003580' }, // why: flag blue
  'South Africa': { local: 'South Africa', en: 'South Africa', colour: '#007a4d' }, // why: Springbok green
  Lesotho: { local: 'Lesotho', en: 'Lesotho', colour: '#00209f' }, // why: flag blue
  Eswatini: { local: 'eSwatini', en: 'Eswatini', colour: '#3e5eb9' }, // why: flag blue
  Madagascar: { local: 'Madagasikara', en: 'Madagascar', colour: '#fc3d32' }, // why: flag red
  Mauritius: { local: 'Mauritius', en: 'Mauritius', colour: '#ea2839' }, // why: flag red
  Seychelles: { local: 'Seychelles', en: 'Seychelles', colour: '#003f87' }, // why: flag blue
  'Federal Republic of Nigeria': { local: 'Nigeria', en: 'Nigeria', colour: '#008751' }, // why: Super Eagles green
  'Republic of the Niger': { local: 'Niger', en: 'Niger', colour: '#e05206' }, // why: flag orange
  'Republic of Benin': { local: 'Benin', en: 'Benin', colour: '#fcd116' }, // why: flag yellow
  Togo: { local: 'Togo', en: 'Togo', colour: '#006a4e' }, // why: flag green
  Ghana: { local: 'Ghana', en: 'Ghana', colour: '#ce1126' }, // why: flag red
  'Burkina Faso': { local: 'Burkina Faso', en: 'Burkina Faso', colour: '#009e49' }, // why: flag green
  'Mali Federation': { local: 'Mali', en: 'Mali', colour: '#fcd116' }, // why: flag gold
  "Republic of Côte d'Ivoire": { local: "Cote d'Ivoire", en: 'Ivory Coast', colour: '#f77f00' }, // why: Les Elephants orange
  'Republic of Liberia': { local: 'Liberia', en: 'Liberia', colour: '#002868' }, // why: flag blue
  'Sierra Leone': { local: 'Sierra Leone', en: 'Sierra Leone', colour: '#1eb53a' }, // why: flag green
  Guinea: { local: 'Guinee', en: 'Guinea', colour: '#ce1126' }, // why: flag red
  'Republic of Guinea-Bissau': { local: 'Guine-Bissau', en: 'Guinea-Bissau', colour: '#fcd116' }, // why: flag yellow
  'Republic of Senegal': { local: 'Senegal', en: 'Senegal', colour: '#00853f' }, // why: flag green
  'Republic of The Gambia': { local: 'The Gambia', en: 'The Gambia', colour: '#3a7dce' }, // why: flag blue
  Mauritania: { local: 'Muritaniya', en: 'Mauritania', colour: '#d01c1f' }, // why: red stripes of the flag (green is Algeria's, gold is Mali's)
  'Republic of Cabo Verde': { local: 'Cabo Verde', en: 'Cape Verde', colour: '#003893' }, // why: flag blue
  'São Tomé and Príncipe': { local: 'Sao Tome e Principe', en: 'Sao Tome and Principe', colour: '#12ad2b' }, // why: flag green
};

// Letters that are not a base letter with an accent, as any-ascii writes them.
const OWN_LETTERS = {
  'ə': 'e', 'Ə': 'E', 'ø': 'o', 'Ø': 'O', 'æ': 'ae', 'Æ': 'Ae', 'œ': 'oe', 'Œ': 'Oe', 'ß': 'ss',
  'đ': 'd', 'Đ': 'D', 'ł': 'l', 'Ł': 'L', 'ı': 'i', 'þ': 'th', 'Þ': 'Th', 'ð': 'd', 'Ð': 'D',
  '‘': "'", '’': "'", 'ʼ': "'", 'ʻ': '',
};

/** Plain Latin letters (a small runtime form of the city pipeline's rule): accents dropped, then only
 *  ASCII letters, spaces, hyphens and apostrophes. */
export function plainName(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\x00-\x7f]/g, (ch) => OWN_LETTERS[ch] ?? ch)
    .replace(/[^A-Za-z '-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Local name, English name and colour of a border name (resolves `parent`; unknown -> default;
 *  disputed -> null names). */
export function countryOf(name) {
  const own = Object.hasOwn(COUNTRIES, name) ? COUNTRIES[name] : undefined;
  if (!own) return { local: plainName(name), en: name, colour: DEFAULT_COLOUR };
  if (own.disputed) return { local: null, en: null, colour: DISPUTED_COLOUR };
  if (!own.parent) return { local: own.local, en: own.en, colour: own.colour };
  const up = countryOf(own.parent);
  return own.local ? { local: own.local, en: own.en, colour: up.colour } : up;
}

/** Hover text: "Local (English)", or one name when both are the same; null for a disputed area, a
 *  missing name, or a name with no plain letters (for example an unknown name in another script). */
export function countryHoverText(name) {
  if (!name) return null;
  const { local, en } = countryOf(name);
  return localEnglish(local, en);
}

/** "Local (English)", for example "Al-Quds (Jerusalem)"; one name when both are the same or there is
 *  no English name; null without a local name. */
export function localEnglish(local, en) {
  if (!local) return null;
  return !en || local === en ? local : `${local} (${en})`;
}

/** Hover text of a map name under the pointer, by its layer: the country names (by border name), the
 *  province names and the city names (local `name`, English `en`); null for other layers. */
export function nameHoverText(layer, props) {
  if (layer === 'country-names') return countryHoverText(props.name);
  if (layer === 'province-names' || layer === 'city-labels') return localEnglish(props.name, props.en);
  return null;
}

/** MapLibre `match` on the feature's `name` from each table name to `pick(countryOf(name), name)`. */
function matchExpr(pick, fallback) {
  const expr = ['match', ['get', 'name']];
  for (const name of Object.keys(COUNTRIES)) expr.push(name, pick(countryOf(name), name));
  expr.push(fallback);
  return expr;
}

/** Fill colour of a border area by its `name`. */
export const countryColourExpr = () => matchExpr((c) => c.colour, DEFAULT_COLOUR);

/** Map name (local) of a border feature by its `name`. Disputed areas, overseas parts (`part`) and names
 *  not in the table show nothing (empty string): an expression cannot strip accents, so a raw source name
 *  never shows. */
export const countryNameExpr = () => matchExpr((c, name) => (COUNTRIES[name].part ? '' : c.local ?? ''), '');

// Colour difference: sRGB hex -> CIE Lab (D65) -> CIEDE2000 (Sharma, Wu & Dalal 2005).
function hexToLab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (0.4124564 * lin[0] + 0.3575761 * lin[1] + 0.1804375 * lin[2]) / 0.95047;
  const y = 0.2126729 * lin[0] + 0.7151522 * lin[1] + 0.072175 * lin[2];
  const z = (0.0193339 * lin[0] + 0.119192 * lin[1] + 0.9503041 * lin[2]) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIEDE2000 difference of two colours (hex strings or Lab triples). */
export function deltaE2000(c1, c2) {
  const [L1, a1, b1] = typeof c1 === 'string' ? hexToLab(c1) : c1;
  const [L2, a2, b2] = typeof c2 === 'string' ? hexToLab(c2) : c2;
  const RAD = Math.PI / 180;
  const Cbar = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hue = (b, ap) => (b === 0 && ap === 0 ? 0 : (Math.atan2(b, ap) / RAD + 360) % 360);
  const hp1 = hue(b1, ap1), hp2 = hue(b2, ap2);
  const dL = L2 - L1, dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) {
    dh = hp2 - hp1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * RAD);
  const Lbar = (L1 + L2) / 2, Cpbar = (Cp1 + Cp2) / 2;
  let hbar = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) <= 180) hbar /= 2;
    else hbar = hbar < 360 ? (hbar + 360) / 2 : (hbar - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hbar - 30) * RAD) + 0.24 * Math.cos(2 * hbar * RAD)
    + 0.32 * Math.cos((3 * hbar + 6) * RAD) - 0.2 * Math.cos((4 * hbar - 63) * RAD);
  const dTheta = 30 * Math.exp(-(((hbar - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpbar ** 7 / (Cpbar ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
  const Sc = 1 + 0.045 * Cpbar, Sh = 1 + 0.015 * Cpbar * T;
  const Rt = -Math.sin(2 * dTheta * RAD) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}
