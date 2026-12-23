import { defineConfig } from 'vite';
import { countryPages } from './scripts/pages/plugin.mjs';

export default defineConfig({
  base: './',
  // A wrong address is an error 404, as on the live site.
  appType: 'mpa',
  // The map (index.html), and countries.html: the form of all pages of the Countries tab, which loads no map code.
  build: { rollupOptions: { input: ['index.html', 'countries.html'] } },
  plugins: [countryPages()],
  // MapLibre v6 starts its worker as an ES module worker (see src/main.js).
  worker: { format: 'es' },
  // The e2e builds write dist/, dist-atlas/ and dist-api/ while a dev server may run.
  server: { watch: { ignored: ['**/dist/**', '**/dist-atlas/**', '**/dist-api/**'] } },
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
