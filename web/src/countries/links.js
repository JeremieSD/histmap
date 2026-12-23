// The addresses of the site, from a page at the top (root './') or one step down (root '../').
export const linksFrom = (root) => ({
  root,
  map: (hash = '') => `${root}${hash}`,
  home: `${root}countries`,
  country: (id, part = '') => `${root}country/${id}${part && `#${part}`}`,
  groups: `${root}groups`,
  group: (id) => `${root}group/${id}`,
  forecasts: `${root}forecasts`,
  states: `${root}states`,
  state: (id) => `${root}state/${id}`,
  /** `query`: { by, region, with: [id] } */
  compare: (query = {}) => {
    const q = Object.entries(query).filter(([, v]) => v?.length).map(([k, v]) => `${k}=${[v].flat().map(encodeURIComponent).join(',')}`).join('&');
    return `${root}compare${q && `?${q}`}`;
  },
});
export const rootOf = (route) => (route.includes('/') ? '../' : './');

/** The id of an armed group on the page of a country. */
export const groupAnchor = (name) => `group-${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
