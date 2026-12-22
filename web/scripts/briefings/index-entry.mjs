/** What index.json keeps of a page: the list, the search (`find`: leaders and parties) and the next vote. */
export function indexEntry(country, page) {
  return {
    id: country.id,
    name: country.name,
    region: country.region,
    next: page.next,
    find: [...page.leaders.map((l) => l.name), ...page.parties.flatMap((p) => (p.short ? [`${p.name} (${p.short})`] : [p.name]))],
  };
}
