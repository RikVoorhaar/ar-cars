import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:3017', ws: true } },
  },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
