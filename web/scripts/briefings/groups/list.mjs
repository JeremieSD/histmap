// The armed groups with their own page: those that the pages of two or more countries describe (a unit test checks that
// none is missing). Two groups can have the same short name (ADF), and one group can have two names (the Pakistani Taliban).
//
// Line format: page id | name | short name | article on English Wikipedia | more articles for the dossier (;) |
// where a country page has it: country = name on that page; country = ...
const TABLE = `
jnim|Jama'at Nusrat al-Islam wal-Muslimin|JNIM|Jama'at Nusrat al-Islam wal-Muslimin|Mali fuel blockade;Iyad Ag Ghaly;JNIM–ISSP war|benin burkina-faso mali niger togo
islamic-state-sahel|Islamic State – Sahel Province|ISSP|Islamic State – Sahel Province|JNIM–ISSP war;War in the Sahel|benin burkina-faso mali niger nigeria
islamic-state-west-africa|Islamic State – West Africa Province|ISWAP|Islamic State – West Africa Province|Boko Haram–ISWAP conflict;Boko Haram insurgency|cameroon chad niger nigeria
islamic-state|Islamic State|IS|Islamic State|Iraqi insurgency (2017–present);Islamic State – Turkey Province;Islamic State insurgency in Syria (2019–present)|iraq jordan syria turkey
allied-democratic-forces|Allied Democratic Forces|ADF|Allied Democratic Forces|Allied Democratic Forces insurgency;Islamic State – Central Africa Province|dr-congo uganda
boko-haram|Boko Haram|JAS|Boko Haram|Boko Haram insurgency;Boko Haram–ISWAP conflict|cameroon chad niger nigeria
islamic-resistance-in-iraq|Islamic Resistance in Iraq|IRI|Islamic Resistance in Iraq|Iraq in the 2026 Iran war;Kata'ib Hezbollah;Popular Mobilization Forces|iraq israel jordan
islamic-state-khorasan|Islamic State – Khorasan Province|ISKP|Islamic State – Khorasan Province|Islamic State–Taliban conflict;2026 Afghanistan–Pakistan war|afghanistan pakistan
pakistani-taliban|Pakistani Taliban|TTP|Pakistani Taliban|2026 Afghanistan–Pakistan war;Insurgency in Khyber Pakhtunkhwa|afghanistan=Tehreek-e-Taliban Pakistan pakistan=Tehrik-i-Taliban Pakistan
jamaat-ansarullah|Tajikistan Jamaat Ansarullah|TJA|Tajikistan Jamaat Ansarullah|Afghanistan–Tajikistan border skirmishes|afghanistan tajikistan
arakan-rohingya-salvation-army|Arakan Rohingya Salvation Army|ARSA|Arakan Rohingya Salvation Army|Conflict in Rakhine State (2016–present);Rohingya conflict|bangladesh myanmar
rohingya-solidarity-organisation|Rohingya Solidarity Organisation|RSO|Rohingya Solidarity Organisation|Conflict in Rakhine State (2016–present);Rohingya conflict|bangladesh myanmar
primeiro-comando-da-capital|Primeiro Comando da Capital|PCC|Primeiro Comando da Capital|Insurgency in Paraguay;Organized crime in Brazil|brazil paraguay
ccmsr|Military Command Council for the Salvation of the Republic|CCMSR|Military Command Council for the Salvation of the Republic|Insurgency in Chad (2016–present)|chad libya
rapid-support-forces|Rapid Support Forces|RSF|Rapid Support Forces|Sudanese civil war (2023–present);Sudan Founding Alliance;Hemedti|chad ethiopia sudan
eln|National Liberation Army|ELN|National Liberation Army (Colombia)|Catatumbo campaign;Colombian conflict|colombia venezuela
comandos-de-la-frontera|Comandos de la Frontera|CDF|Comandos de la Frontera|Colombian conflict;FARC dissidents|colombia ecuador
ms-13|Mara Salvatrucha|MS-13|MS-13|Salvadoran gang crackdown;Crime in El Salvador;18th Street gang|el-salvador guatemala
lashkar-e-taiba|Lashkar-e-Taiba|LeT|Lashkar-e-Taiba|The Resistance Front;Hafiz Saeed;Insurgency in Jammu and Kashmir|india pakistan
jaish-e-mohammed|Jaish-e-Mohammed|JeM|Jaish-e-Mohammed|Masood Azhar;Insurgency in Jammu and Kashmir|india pakistan
hizbul-mujahideen|Hizbul Mujahideen|HM|Hizbul Mujahideen|Syed Salahuddin;Insurgency in Jammu and Kashmir|india pakistan
pkk|Kurdistan Workers' Party|PKK|Kurdistan Workers' Party|2025 PKK–Turkey peace process;Kurdistan Workers' Party insurgency;Abdullah Öcalan|iraq turkey
hamas|Hamas||Hamas|Gaza peace plan;Gaza–Israel conflict;Khalil al-Hayya|israel palestine
hezbollah|Hezbollah||Hezbollah|2026 Lebanon war;Hezbollah–Israel conflict (2023–present);Naim Qassem;Disarmament of Hezbollah|israel lebanon
popular-forces|Popular Forces||Popular Forces|Yasser Abu Shabab;Popular Army – Northern Forces|israel palestine
counter-terrorism-strike-force|Counter-Terrorism Strike Force|CTSF|Counter-Terrorism Strike Force|Hossam al-Astal;Popular Forces|israel palestine
al-shabaab|Al-Shabaab||Al-Shabaab (militant group)|Somali Civil War (2009–present);Terrorism in Kenya;2025 Shabelle offensive|kenya somalia
lakurawa|Lakurawa||Lakurawa|Nigerian bandit conflict;Islamist insurgency in Niger|niger nigeria
tren-de-aragua|Tren de Aragua||Tren de Aragua|Operation Southern Spear;Peruvian security crisis|peru venezuela
russian-volunteer-corps|Russian Volunteer Corps|RVC|Russian Volunteer Corps|Denis Kapustin (militant);Attacks in Russia during the Russo-Ukrainian war (2022–present)|russia ukraine
freedom-of-russia-legion|Freedom of Russia Legion|FRL|Freedom of Russia Legion|Attacks in Russia during the Russo-Ukrainian war (2022–present);Russian partisan movement (2022–present)|russia ukraine
houthis|Houthis||Houthis|Red Sea crisis;Houthis in the 2026 Iran war;2026 Yemen offensives;Houthi blockade of Saudi Arabia|saudi-arabia yemen
palestinian-islamic-jihad|Palestinian Islamic Jihad|PIJ|Palestinian Islamic Jihad|Palestinian Joint Operations Room;Ziyad al-Nakhalah|israel palestine
`;

/** [{ id, name, short, article, more: [article], on: [[country id, name on its page]] }] */
export const GROUP_LIST = TABLE.trim().split('\n').map((line) => {
  const [id, name, short, article, more, places] = line.split('|');
  // "afghanistan=Tehreek-e-Taliban Pakistan pakistan=..." : a new place begins at a word with "=" or stands alone.
  const on = places.includes('=') ? [...places.matchAll(/([a-z-]+)=(.*?)(?= [a-z-]+=|$)/g)].map((m) => [m[1], m[2]]) : places.split(' ').map((c) => [c, name]);
  return { id, name, short: short || null, article, more: more.split(';').filter(Boolean), on };
});
