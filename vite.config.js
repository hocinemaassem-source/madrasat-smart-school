import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Serves the unpacked offline Grade 3 media pack (packs-data/g3/*) directly
 * during web/dev preview so all 1,248 MP3 files and 8 PDF textbooks work
 * locally without inflating the lightweight Capacitor Android APK (dist/).
 */
function serveLocalPacksPlugin() {
  const packsRoot = path.resolve(__dirname, 'packs-data');
  const mimeMap = {
    '.mp3': 'audio/mpeg',
    '.pdf': 'application/pdf',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
  };

  function handlePackRequest(req, res, next) {
    const cleanUrl = (req.url || '').split('?')[0];
    let relPath = null;
    if (cleanUrl.startsWith('/packs/')) {
      relPath = cleanUrl.slice('/packs/'.length);
    } else if (cleanUrl.startsWith('/audio/') || cleanUrl.startsWith('/books/')) {
      relPath = 'g3/' + cleanUrl.slice(1);
    }
    if (!relPath) return next();

    const fullPath = path.resolve(packsRoot, relPath);
    if (!fullPath.startsWith(packsRoot) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      return next();
    }
    const ext = path.extname(fullPath).toLowerCase();
    const stat = fs.statSync(fullPath);
    const mime = mimeMap[ext] || 'application/octet-stream';

    // Support HTTP Range requests for PDF.js & HTML5 audio seeking
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mime,
      });
      fs.createReadStream(fullPath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    });
    fs.createReadStream(fullPath).pipe(res);
  }

  return {
    name: 'serve-local-packs',
    configureServer(server) {
      server.middlewares.use(handlePackRequest);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handlePackRequest);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serveLocalPacksPlugin()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-motion': ['framer-motion'],
          'vendor-pdf': ['pdfjs-dist'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
});
