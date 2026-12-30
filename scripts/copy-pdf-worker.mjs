#!/usr/bin/env node
/**
 * Copies the pdf.js worker into public/ so the browser loads it from our own
 * origin, always matching the installed pdfjs-dist version. Runs before
 * `dev` and `build`.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const source = require.resolve('pdfjs-dist/build/pdf.worker.min.mjs');
const target = join(root, 'public', 'pdfjs', 'pdf.worker.min.mjs');
mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log('pdf.js worker copied to public/pdfjs/');
