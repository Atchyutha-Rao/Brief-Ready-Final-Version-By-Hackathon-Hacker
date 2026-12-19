import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import { minify } from 'terser';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = resolve(root, 'public');

async function buildScript(sourceName, outputName) {
  const source = await readFile(resolve(publicDir, sourceName), 'utf8');
  const result = await minify(source, {
    ecma: 2020,
    compress: {
      passes: 2
    },
    mangle: true,
    format: {
      comments: false,
      ecma: 2020
    }
  });
  if (!result.code) throw new Error(`Terser produced no output for ${sourceName}`);
  await writeFile(resolve(publicDir, outputName), `${result.code}\n`, 'utf8');
}

async function buildStyles(sourceName, outputName) {
  const source = await readFile(resolve(publicDir, sourceName), 'utf8');
  const result = await transform(source, {
    loader: 'css',
    minify: true,
    legalComments: 'none',
    target: 'es2020'
  });
  if (!result.code) throw new Error(`esbuild produced no output for ${sourceName}`);
  await writeFile(resolve(publicDir, outputName), result.code, 'utf8');
}

await mkdir(publicDir, { recursive: true });
await Promise.all([
  buildScript('app.js', 'app.min.js'),
  buildScript('studio.js', 'studio.min.js'),
  buildStyles('final.css', 'final.min.css')
]);

console.log('Built public/app.min.js, public/studio.min.js and public/final.min.css');
