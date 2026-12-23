import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * js-aruco2 exports by assigning to the top-level `this`, which bundlers cannot follow.
 * Rewrites its two relevant files as ES modules with the same default export.
 */
function jsAruco2(): Plugin {
  return {
    name: 'js-aruco2-esm',
    transform(code, id) {
      const file = /js-aruco2\/src\/(aruco|cv)\.js/.exec(id)?.[1];
      if (!file) return;
      const out =
        file === 'cv'
          ? code.replace('this.CV = CV;', 'export { CV };\nexport default { CV };')
          : code
              .replace("var CV = this.CV || require('./cv').CV;", "import { CV } from './cv.js';")
              .replace('this.AR = AR;', 'export default { AR };');
      if (out === code || !/^export /m.test(out)) this.error(`js-aruco2 changed: ${id}`);
      return { code: out, map: null };
    },
  };
}

export default defineConfig({
  plugins: [svelte(), jsAruco2()],
  optimizeDeps: { exclude: ['js-aruco2'] },
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:3017', ws: true } },
  },
  worker: { format: 'es', plugins: () => [jsAruco2()] },
  // Some of them play minutes of town life, several at a time.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
