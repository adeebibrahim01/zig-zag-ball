// Builds the game into dist/. Use "node build.mjs --dev" for a build with test hooks.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';

const dev = process.argv.includes('--dev');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2019'],
  outfile: 'dist/game.js',
  define: { __DEV__: dev ? 'true' : 'false' },
  legalComments: 'none',
  banner: { js: '/* Zig Zag Ball: Prism Drift. Includes three.js (MIT License, Copyright 2010-2026 three.js authors). */' },
});

let total = 0;
for (const f of readdirSync('dist')) {
  const s = statSync('dist/' + f).size;
  total += s;
  console.log(f.padEnd(14), (s / 1024).toFixed(1) + ' KiB');
}
console.log('total'.padEnd(14), (total / 1024).toFixed(1) + ' KiB', dev ? '(dev build)' : '(release build)');
