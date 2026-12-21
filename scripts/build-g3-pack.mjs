#!/usr/bin/env node
// Builds the distributable Grade 3 offline media pack (dist-packs/g3/) with manifest.json
// ready for GitHub Releases or direct HTTPS hosting.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.cwd();
const srcPack = path.join(root, 'packs-data', 'g3');
const outPack = path.join(root, 'dist-packs', 'g3');

if (!fs.existsSync(srcPack)) {
  console.error('Missing packs-data/g3 directory.');
  process.exit(1);
}

fs.mkdirSync(outPack, { recursive: true });

const files = [];
let totalBytes = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name !== 'manifest.json') {
      const rel = path.relative(srcPack, full).split(path.sep).join('/');
      const buf = fs.readFileSync(full);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
      totalBytes += buf.length;
      files.push({ path: rel, size: buf.length, sha256 });
    }
  }
}

walk(srcPack);

const manifest = {
  packId: 'g3',
  gradeCode: 'G3',
  title: 'حزمة السنة الثالثة ابتدائي',
  version: '3.0.0',
  baseUrl:
    'https://github.com/hocinemaassem-source/madrasat-smart-school/releases/download/pack-g3-v3.0.0/',
  totalFiles: files.length,
  totalBytes,
  audioCount: files.filter((f) => f.path.endsWith('.mp3')).length,
  pdfCount: files.filter((f) => f.path.endsWith('.pdf')).length,
  files,
};

fs.writeFileSync(path.join(outPack, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(
  `Built G3 manifest: ${manifest.audioCount} MP3s, ${manifest.pdfCount} PDFs, ${(totalBytes / 1024 / 1024).toFixed(1)} MB`
);
