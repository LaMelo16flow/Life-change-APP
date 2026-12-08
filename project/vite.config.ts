import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Unique id for each build; the running app compares it with /version.json
// to detect that a new version was deployed and reload itself.
const BUILD_ID = process.env.GITHUB_SHA?.slice(0, 12) || Date.now().toString(36);

// GitHub Pages has no server routing: a page address such as /cart is not a
// file, so GitHub answers with 404.html. Make that a copy of the app so every
// page address opens the app on the right page.
function spaFallback(): Plugin {
  let outDir = 'dist';
  return {
    name: 'lc-spa-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const index = path.resolve(outDir, 'index.html');
      if (fs.existsSync(index)) fs.copyFileSync(index, path.resolve(outDir, '404.html'));
    },
  };
}

function versionFile(): Plugin {
  return {
    name: 'lc-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: BUILD_ID, builtAt: new Date().toISOString() }),
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), versionFile(), spaFallback()],
  base: '/Life-change-APP/',
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_ID),
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
