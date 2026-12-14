import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const htmlPath = path.join(rootDir, 'index.html');
const cssPath = path.join(rootDir, 'style.css');
const dataPath = path.join(rootDir, 'data', 'countries.js');
const appPath = path.join(rootDir, 'app.js');
const distDir = path.join(rootDir, 'dist');
const outPath = path.join(distDir, 'flag-quiz.html');

const html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const dataSrc = fs.readFileSync(dataPath, 'utf8');
const appSrc = fs.readFileSync(appPath, 'utf8');

// Strip ES module export/import syntax to create a clean browser IIFE
// (works seamlessly via file:// without CORS module errors)
const inlinedData = dataSrc.replace(/^\s*export\s+const\s+COUNTRIES\s*=/m, 'const COUNTRIES =');
const inlinedApp = appSrc.replace(/^\s*import\s+\{\s*COUNTRIES\s*\}\s+from\s+['"][^'"]+['"];\s*$/m, '');

// Escape closing script tags defensively
const safeScript = `(() => {\n'use strict';\n${inlinedData}\n${inlinedApp}\n})();`.replace(
  /<\/script>/gi,
  '<\\/script>'
);

let bundled = html;

const cssLinkRegex = /<link\s+rel="stylesheet"\s+href="\.\/style\.css"\s*\/?>/;
if (!cssLinkRegex.test(bundled)) {
  throw new Error('Could not locate ./style.css link tag in index.html');
}
bundled = bundled.replace(cssLinkRegex, () => `<style>\n${css}\n  </style>`);

const appScriptRegex = /<script\s+type="module"\s+src="\.\/app\.js"><\/script>/;
if (!appScriptRegex.test(bundled)) {
  throw new Error('Could not locate ./app.js script tag in index.html');
}
bundled = bundled.replace(appScriptRegex, () => `<script>\n${safeScript}\n  </script>`);

fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(outPath, bundled, 'utf8');

const sizeKb = (Buffer.byteLength(bundled, 'utf8') / 1024).toFixed(1);
console.log(`✅ Built standalone file: dist/flag-quiz.html (${sizeKb} KB)`);
