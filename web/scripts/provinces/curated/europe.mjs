// Checked province names for European provinces whose Wikidata label gives a name in a wrong form
// (a genitive, an adjective, an official long form or a wrong romanization).
import { province as p } from './helpers.mjs';

export default [
  // Belgium: the regions in their own language (Dutch for Flanders, French for Wallonia). Brussels is
  // Dutch and French; the city table names the city "Bruxelles" (Belgium, from 1830), and the region
  // follows the city. English names: Flanders, Wallonia, Brussels (the labels give "Flemish Region",
  // "Brussels-Capital Region").
  p('Q9337', 'Vlaanderen', null, 'Flanders'),
  p('Q231', 'Wallonie', null, 'Wallonia'),
  p('Q240', 'Bruxelles', 'Q239', 'Brussels'),

  // Bulgaria (the official Bulgarian transliteration, as "Sofia" in the city table): the oblast of Sofia
  // has only an adjectival name, so it keeps "oblast" (as the other adjectival names of the build:
  // "Moskovskaya oblast"); the capital city's oblast is "Sofia-grad". Haskovo and Targovishte: the build
  // romanizes these two in the Russian way (Khaskovo, Targovishche).
  p('Q202904', 'Sofiyska oblast'),
  p('Q1585725', 'Sofia-grad'),
  p('Q182809', 'Haskovo'),
  p('Q2012589', 'Targovishte'),

  // Latvia: the planning regions in the nominative (the labels are genitives: "Vidzemes regions")
  p('Q16355759', 'Vidzeme'),
  p('Q6447622', 'Kurzeme'),
  p('Q16361110', 'Latgale'),
  p('Q16356777', 'Zemgale'),
  p('Q2600641', 'Riga', 'Q1773'),

  // Serbia: the districts as "<adjective> okrug" in Serbian Latin (the labels mix "upravni okrug",
  // "okrug" and bare adjectives from Cyrillic labels: "Zapadnobachki"); plain letters (c for c-caron)
  p('Q648758', 'Severnobacki okrug'),
  p('Q735169', 'Zapadnobacki okrug'),
  p('Q648718', 'Juznobacki okrug'),
  p('Q728041', 'Severnobanatski okrug'),
  p('Q425782', 'Srednjobanatski okrug'),
  p('Q720030', 'Juznobanatski okrug'),
  p('Q217331', 'Sremski okrug'),
  p('Q867803', 'Macvanski okrug'),
  p('Q1048139', 'Kolubarski okrug'),
  p('Q778561', 'Podunavski okrug'),
  p('Q861539', 'Branicevski okrug'),
  p('Q544118', 'Sumadijski okrug'),
  p('Q867816', 'Pomoravski okrug'),
  p('Q477586', 'Borski okrug'),
  p('Q967339', 'Zajecarski okrug'),
  p('Q478278', 'Zlatiborski okrug'),
  p('Q915380', 'Moravicki okrug'),
  p('Q1061082', 'Raski okrug'),
  p('Q1043446', 'Rasinski okrug'),
  p('Q1061076', 'Nisavski okrug'),
  p('Q1048184', 'Toplicki okrug'),
  p('Q580069', 'Pirotski okrug'),
  p('Q876541', 'Jablanicki okrug'),
  p('Q1061099', 'Pcinjski okrug'),
  p('Q2017517', 'Kosovskomitrovacki okrug'),

  // North Macedonia: the statistical regions as "<adjective> region", lower case, in the official
  // Macedonian romanization (sh, ch). English names of the four regions named after a direction: the
  // noun, not the bare adjective of the label ("Southwestern Statistical Region" → "Southwest").
  p('Q21115', 'Skopski region'),
  p('Q743691', 'Vardarski region'),
  p('Q1461478', 'Pelagoniski region'),
  p('Q1587956', 'Poloshki region'),
  p('Q1415305', 'Jugozapaden region', null, 'Southwest'),
  p('Q2077037', 'Jugoistochen region', null, 'Southeast'),
  p('Q2077026', 'Severoistochen region', null, 'Northeast'),
  p('Q1465731', 'Istochen region', null, 'East'),

  // Belarus: Belarusian with h for the Belarusian g (Hrodna had the Russian label "Grodnenskaya oblast")
  p('Q191061', 'Hrodzenskaya voblasts'),
  p('Q188732', 'Homelskaya voblasts'),
  p('Q189822', 'Mahileuskaya voblasts'),

  // Albania: the counties in the indefinite form of their seats, as in the city table (Durres, Vlore,
  // Elbasan; the build took the definite forms "Durresi", "Vlora" or the genitive "Qarku i Dibres")
  p('Q189296', 'Berat'),
  p('Q192866', 'Diber'),
  p('Q192853', 'Durres'),
  p('Q193790', 'Elbasan'),
  p('Q231900', 'Fier'),
  p('Q193454', 'Gjirokaster'),
  p('Q193464', 'Korce'),
  p('Q231896', 'Kukes'),
  p('Q193436', 'Lezhe'),
  p('Q193438', 'Shkoder'),
  p('Q229892', 'Tirana', 'Q19689'),
  p('Q192849', 'Vlore'),

  // Montenegro: Ulcinj (the build gave the Cyrillic form "Ultsinj" from 2006) and Cetinje (without
  // "Prijestonica", old royal capital)
  p('Q3305169', 'Ulcinj'),
  p('Q3305075', 'Cetinje'),

  // Other names that must agree with the city table: Groningen (the label is Gronings, "Grinslan"),
  // the canton of Sankt Gallen, Bremen (without "Freie Hansestadt"), Sankt Petersburg as the city table
  // writes it ("Saint Petersburg"), the castello of San Marino (without "Citta di")
  p('Q752', 'Groningen'),
  p('Q12746', 'Sankt Gallen'),
  p('Q1209', 'Bremen'),
  p('Q656', 'Saint Petersburg'),
  p('Q1848', 'San Marino'),

  // Cyprus: the districts in the nominative (the labels are genitives after "Eparchia"); Keryneia has no
  // unit in Natural Earth (it is in the north)
  p('Q59147', 'Lefkosia', 'Q3856'),
  p('Q59150', 'Lemesos', 'Q185632'),
  p('Q59153', 'Larnaka'),
  p('Q59148', 'Ammochostos'),
  p('Q59133', 'Pafos'),

  // Greece: the regions in the nominative, without "Perifereia" (the labels are genitives after it:
  // "Perifereia Kentrikis Makedonias"); the official romanization (ELOT 743), plain letters
  p('Q17152', 'Kentriki Makedonia'),
  p('Q165408', 'Dytiki Makedonia'),
  p('Q171314', 'Anatoliki Makedonia kai Thraki'),
  p('Q166919', 'Thessalia'),
  p('Q180484', 'Ipeiros'),
  p('Q1147674', 'Ionia Nisia'),
  p('Q170291', 'Dytiki Ellada'),
  p('Q199580', 'Sterea Ellada'),
  p('Q758056', 'Attiki'),
  p('Q202484', 'Peloponnisos'),
  p('Q173620', 'Voreio Aigaio'),
  p('Q173616', 'Notio Aigaio'),
  p('Q34374', 'Kriti'),
];
