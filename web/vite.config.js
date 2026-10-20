import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // MapLibre v6 starts its worker as an ES module worker (see src/main.js).
  worker: { format: 'es' },
  // The e2e builds write dist/ and dist-atlas/ while a dev server may run.
  server: { watch: { ignored: ['**/dist/**', '**/dist-atlas/**'] } },
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
