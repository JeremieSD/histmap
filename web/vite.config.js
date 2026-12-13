import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // MapLibre v6 starts its worker as an ES module worker (see src/main.js).
  worker: { format: 'es' },
  // The e2e builds write dist/, dist-atlas/ and dist-api/ while a dev server may run.
  server: { watch: { ignored: ['**/dist/**', '**/dist-atlas/**', '**/dist-api/**'] } },
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
