/** What index.json keeps of a page: the list, the search (`find`: leaders, parties and armed groups) and the next vote. */
export function indexEntry(country, page) {
  return {
    id: country.id,
    name: country.name,
    region: country.region,
    next: page.next,
    find: [...page.leaders.map((l) => l.name), ...new Set([...page.parties, ...page.armed.groups].map((p) => (p.short ? `${p.name} (${p.short})` : p.name)))],
  };
}
