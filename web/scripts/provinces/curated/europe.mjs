// Checked province names for European provinces whose Wikidata label gives a name in a wrong form
// (a genitive, an adjective, an official long form or a wrong romanization).
import { province as p } from './helpers.mjs';

export default [
  // Belgium: the regions in their own language (Dutch for Flanders, French for Wallonia). Brussels is
  // Dutch and French; the city table names the city "Bruxelles" (Belgium, from 1830), and the region
  // follows the city.
  p('Q9337', 'Vlaanderen'),
  p('Q231', 'Wallonie'),
  p('Q240', 'Bruxelles', 'Q239'),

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

  // Cyprus: the districts in the nominative (the labels are genitives after "Eparchia"); Keryneia has no
  // unit in Natural Earth (it is in the north)
  p('Q59147', 'Lefkosia', 'Q3856'),
  p('Q59150', 'Lemesos', 'Q185632'),
  p('Q59153', 'Larnaka'),
  p('Q59148', 'Ammochostos'),
  p('Q59133', 'Pafos'),
];
