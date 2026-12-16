import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = path.resolve(__dirname, '..', 'fonts');

let fontBuffersPromise = null;

async function loadFonts() {
  if (!fontBuffersPromise) {
    fontBuffersPromise = Promise.all([
      fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Regular.ttf')),
      fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Bold.ttf'))
    ]).then(([regular, bold]) => ({ regular, bold }));
  }
  return fontBuffersPromise;
}

export async function embedSubsetFontCss(text, { includeBold = true } = {}) {
  const { regular, bold } = await loadFonts();
  const uniqueChars = Array.from(new Set([...String(text ?? ''), ' ', '0', '1'])).join('');

  const regularWoff2 = await subsetFont(regular, uniqueChars, { targetFormat: 'woff2' });
  const rules = [
    `@font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      font-display: swap;
      src: url('data:font/woff2;base64,${regularWoff2.toString('base64')}') format('woff2');
    }`
  ];

  if (includeBold) {
    const boldWoff2 = await subsetFont(bold, uniqueChars, { targetFormat: 'woff2' });
    rules.push(`@font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      font-display: swap;
      src: url('data:font/woff2;base64,${boldWoff2.toString('base64')}') format('woff2');
    }`);
  }

  return rules.join('\n');
}
