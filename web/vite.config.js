import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  test: {
    include: ['test/unit/**/*.test.js'],
  },
});
