import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function collectDistFiles(dir: string, root: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistFiles(full, root, out);
    } else if (entry.isFile()) {
      const rel = '/' + path.relative(root, full).split(path.sep).join('/');
      if (rel === '/sw.js' || rel.endsWith('.map')) continue;
      out.push(rel);
    }
  }
}

function proasnPwaSwPlugin(): Plugin {
  let distDir = path.resolve(__dirname, 'dist');
  return {
    name: 'proasn-pwa-sw',
    apply: 'build',
    configResolved(cfg) {
      distDir = path.resolve(cfg.root, cfg.build.outDir || 'dist');
    },
    closeBundle() {
      const tplPath = path.resolve(__dirname, 'src/sw-template.js');
      if (!fs.existsSync(tplPath) || !fs.existsSync(distDir)) return;

      const discovered: string[] = [];
      collectDistFiles(distDir, distDir, discovered);
      discovered.sort();

      const precacheUrls = Array.from(
        new Set([
          '/',
          '/AsesmenProASN',
          ...discovered.filter(
            (u) =>
              u.startsWith('/assets/') ||
              u.startsWith('/fonts/') ||
              u.startsWith('/icons/') ||
              u.startsWith('/brand/') ||
              u === '/theme-init.js' ||
              u === '/favicon.svg' ||
              u === '/apple-touch-icon.png' ||
              u === '/site.webmanifest'
          ),
        ])
      );

      const h = crypto.createHash('sha256');
      for (const u of precacheUrls) {
        const fp = path.join(distDir, u.slice(1));
        const size = fs.existsSync(fp) ? fs.statSync(fp).size : 0;
        h.update(`${u}:${size};`);
      }
      const cacheVersion = h.digest('hex').slice(0, 10);
      const tpl = fs.readFileSync(tplPath, 'utf-8');
      const output = tpl
        .replace("'__CACHE_VERSION__'", JSON.stringify(cacheVersion))
        .replace('__PRECACHE_URLS__', JSON.stringify(precacheUrls, null, 2));

      fs.writeFileSync(path.join(distDir, 'sw.js'), output, 'utf-8');
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), proasnPwaSwPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
