// The countries of the Countries tab: the 193 member states of the United Nations, its two observer states
// (Palestine and Vatican City), and Kosovo and Taiwan, which many states deal with as countries. The list is a
// choice of scope, not a statement about status.
//
// Line format: ISO3 | name | Wikipedia article (when not the name) | name in a sentence, "2026 in ..." (when not
// the name). `name` is also the English name in src/era-styles/countries.js, which joins a page to the map.

import { slugOf } from '../../src/countries/ids.js';

const TABLE = {
  Europe: `
ALB|Albania
AND|Andorra
AUT|Austria
BLR|Belarus
BEL|Belgium
BIH|Bosnia and Herzegovina
BGR|Bulgaria
HRV|Croatia
CYP|Cyprus
CZE|Czechia|Czech Republic|the Czech Republic
DNK|Denmark
EST|Estonia
FIN|Finland
FRA|France
DEU|Germany
GRC|Greece
HUN|Hungary
ISL|Iceland
IRL|Ireland|Republic of Ireland|Ireland
ITA|Italy
XKX|Kosovo
LVA|Latvia
LIE|Liechtenstein
LTU|Lithuania
LUX|Luxembourg
MLT|Malta
MDA|Moldova
MCO|Monaco
MNE|Montenegro
NLD|Netherlands||the Netherlands
MKD|North Macedonia
NOR|Norway
POL|Poland
PRT|Portugal
ROU|Romania
RUS|Russia
SMR|San Marino
SRB|Serbia
SVK|Slovakia
SVN|Slovenia
ESP|Spain
SWE|Sweden
CHE|Switzerland
UKR|Ukraine
GBR|United Kingdom||the United Kingdom
VAT|Vatican City`,
  'Middle East and North Africa': `
DZA|Algeria
BHR|Bahrain
EGY|Egypt
IRN|Iran
IRQ|Iraq
ISR|Israel
JOR|Jordan
KWT|Kuwait
LBN|Lebanon
LBY|Libya
MAR|Morocco
OMN|Oman
PSE|Palestine||the State of Palestine
QAT|Qatar
SAU|Saudi Arabia
SYR|Syria
TUN|Tunisia
TUR|Turkey
ARE|United Arab Emirates||the United Arab Emirates
YEM|Yemen`,
  'Sub-Saharan Africa': `
AGO|Angola
BEN|Benin
BWA|Botswana
BFA|Burkina Faso
BDI|Burundi
CMR|Cameroon
CPV|Cape Verde
CAF|Central African Republic||the Central African Republic
TCD|Chad
COM|Comoros||the Comoros
COG|Congo|Republic of the Congo|the Republic of the Congo
COD|DR Congo|Democratic Republic of the Congo|the Democratic Republic of the Congo
DJI|Djibouti
GNQ|Equatorial Guinea
ERI|Eritrea
SWZ|Eswatini
ETH|Ethiopia
GAB|Gabon
GHA|Ghana
GIN|Guinea
GNB|Guinea-Bissau
CIV|Ivory Coast
KEN|Kenya
LSO|Lesotho
LBR|Liberia
MDG|Madagascar
MWI|Malawi
MLI|Mali
MRT|Mauritania
MUS|Mauritius
MOZ|Mozambique
NAM|Namibia
NER|Niger
NGA|Nigeria
RWA|Rwanda
STP|Sao Tome and Principe|São Tomé and Príncipe|São Tomé and Príncipe
SEN|Senegal
SYC|Seychelles
SLE|Sierra Leone
SOM|Somalia
ZAF|South Africa
SSD|South Sudan
SDN|Sudan
TZA|Tanzania
GMB|The Gambia||the Gambia
TGO|Togo
UGA|Uganda
ZMB|Zambia
ZWE|Zimbabwe`,
  'Central and South Asia': `
AFG|Afghanistan
ARM|Armenia
AZE|Azerbaijan
BGD|Bangladesh
BTN|Bhutan
GEO|Georgia|Georgia (country)|Georgia (country)
IND|India
KAZ|Kazakhstan
KGZ|Kyrgyzstan
MDV|Maldives||the Maldives
NPL|Nepal
PAK|Pakistan
LKA|Sri Lanka
TJK|Tajikistan
TKM|Turkmenistan
UZB|Uzbekistan`,
  'East and South-East Asia': `
BRN|Brunei
KHM|Cambodia
CHN|China
TLS|East Timor|Timor-Leste|Timor-Leste
IDN|Indonesia
JPN|Japan
LAO|Laos
MYS|Malaysia
MNG|Mongolia
MMR|Myanmar
PRK|North Korea
PHL|Philippines||the Philippines
SGP|Singapore
KOR|South Korea
TWN|Taiwan
THA|Thailand
VNM|Vietnam`,
  Oceania: `
AUS|Australia
FJI|Fiji
KIR|Kiribati
MHL|Marshall Islands||the Marshall Islands
FSM|Micronesia|Federated States of Micronesia|the Federated States of Micronesia
NRU|Nauru
NZL|New Zealand
PLW|Palau
PNG|Papua New Guinea
WSM|Samoa
SLB|Solomon Islands||the Solomon Islands
TON|Tonga
TUV|Tuvalu
VUT|Vanuatu`,
  'North America and the Caribbean': `
ATG|Antigua and Barbuda
BRB|Barbados
BLZ|Belize
CAN|Canada
CRI|Costa Rica
CUB|Cuba
DMA|Dominica
DOM|Dominican Republic||the Dominican Republic
SLV|El Salvador
GRD|Grenada
GTM|Guatemala
HTI|Haiti
HND|Honduras
JAM|Jamaica
MEX|Mexico
NIC|Nicaragua
PAN|Panama
KNA|Saint Kitts and Nevis
LCA|Saint Lucia
VCT|Saint Vincent|Saint Vincent and the Grenadines|Saint Vincent and the Grenadines
BHS|The Bahamas||the Bahamas
TTO|Trinidad and Tobago
USA|United States||the United States`,
  'South America': `
ARG|Argentina
BOL|Bolivia
BRA|Brazil
CHL|Chile
COL|Colombia
ECU|Ecuador
GUY|Guyana
PRY|Paraguay
PER|Peru
SUR|Suriname
URY|Uruguay
VEN|Venezuela`,
};

/** @type {{ id: string, iso3: string, name: string, title: string, inName: string, region: string }[]} */
export const COUNTRY_LIST = Object.entries(TABLE).flatMap(([region, lines]) => lines.trim().split('\n').map((line) => {
  const [iso3, name, title, inName] = line.split('|');
  return { id: slugOf(name), iso3, name, title: title || name, inName: inName || name, region };
}));

export const REGIONS = Object.keys(TABLE);
