#!/usr/bin/env node
// Syncs all bundled Grade 3 offline assets (8 PDF textbooks, 1,248 MP3 audio files,
// and pdfjs-dist cmaps + standard_fonts) into public/ so both Web builds (dist/)
// and Capacitor Android APKs include 100% offline media on first launch.

import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const packSrc = path.join(root, 'packs-data', 'g3');
const pubDir = path.join(root, 'public');
const pdfjsRoot = path.join(root, 'node_modules', 'pdfjs-dist');

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dst, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      count += copyDir(srcPath, dstPath);
    } else {
      // Skip if identical size already exists (fast incremental sync)
      if (fs.existsSync(dstPath) && fs.statSync(dstPath).size === fs.statSync(srcPath).size) {
        count++;
        continue;
      }
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
  return count;
}

const cmapsCount = copyDir(path.join(pdfjsRoot, 'cmaps'), path.join(pubDir, 'cmaps'));
const stdFontsCount = copyDir(path.join(pdfjsRoot, 'standard_fonts'), path.join(pubDir, 'standard_fonts'));

if (!fs.existsSync(packSrc)) {
  console.warn(
    `[sync-bundled-g3] packs-data/g3 not found — synced ${cmapsCount} cmaps and ${stdFontsCount} standard fonts.`
  );
  process.exit(0);
}

const pdfCount = copyDir(path.join(packSrc, 'books'), path.join(pubDir, 'books'));
const audioCount = copyDir(path.join(packSrc, 'audio'), path.join(pubDir, 'audio'));

// Write full bundled manifest to public/assets/pack-g3-manifest.json so packManager can verify real files
const fullManifestSrc = path.join(packSrc, 'manifest.json');
if (fs.existsSync(fullManifestSrc)) {
  const manifest = JSON.parse(fs.readFileSync(fullManifestSrc, 'utf8'));
  const verificationTargets = [
    ...manifest.files.filter((f) => f.path.endsWith('.pdf')),
    // Include representative lesson & word MP3s from every subject for fast real verification
    ...manifest.files
      .filter((f) => f.path.endsWith('.mp3'))
      .filter((f, idx, arr) => {
        const dir = f.path.split('/').slice(0, 2).join('/');
        return arr.findIndex((x) => x.path.startsWith(dir + '/')) === idx || idx % 40 === 0;
      }),
  ];
  const bundledManifest = {
    packId: manifest.packId || 'g3',
    gradeCode: manifest.gradeCode || 'G3',
    title: manifest.title || 'قرية السنة الثالثة ابتدائي',
    version: '3.1.0',
    bundled: true,
    totalFiles: manifest.totalFiles,
    totalBytes: manifest.totalBytes,
    audioCount: manifest.audioCount,
    pdfCount: manifest.pdfCount,
    verificationFiles: verificationTargets.map((f) => ({ path: f.path, size: f.size })),
  };
  fs.mkdirSync(path.join(pubDir, 'assets'), { recursive: true });
  fs.writeFileSync(
    path.join(pubDir, 'assets', 'pack-g3-manifest.json'),
    JSON.stringify(bundledManifest, null, 2),
    'utf8'
  );
}

console.log(
  `[sync-bundled-g3] Synced into public/: ${pdfCount} PDFs, ${audioCount} MP3s, ${cmapsCount} cmaps, ${stdFontsCount} standard fonts.`
);
