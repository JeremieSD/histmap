import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Two pages: the map (index.html) and the Countries tab (countries.html), which loads no map code.
  build: { rollupOptions: { input: ['index.html', 'countries.html'] } },
  // MapLibre v6 starts its worker as an ES module worker (see src/main.js).
  worker: { format: 'es' },
  // The e2e builds write dist/, dist-atlas/ and dist-api/ while a dev server may run.
  server: { watch: { ignored: ['**/dist/**', '**/dist-atlas/**', '**/dist-api/**'] } },
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
