import { mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await copyFile('src/cloud-sync.js', 'dist/cloud-sync.js');
await build({ entryPoints: ['src/blob-upload.js'], bundle: true, format: 'esm', platform: 'browser', minify: true, outfile: 'dist/blob-upload.js' });
