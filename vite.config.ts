import { defineConfig } from 'vite';

// base './' keeps the built app working at any path (domain root or /repo/ on GitHub Pages).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
  test: {
    environment: 'node',
  },
});
