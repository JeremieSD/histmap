import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // MapLibre v6 starts its worker as an ES module worker (see src/main.js).
  worker: { format: 'es' },
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
