import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

/**
 * Lightweight XML/SVG structural validator:
 * - Verifies balanced tags (stack check)
 * - Verifies no <script>, <foreignObject>, or external http(s) references
 * - Verifies embedded JetBrains Mono base64 font and prefers-reduced-motion media query
 * - Verifies all referenced SVGs in README.md exist on disk
 */
function validateSvgXml(svg, filename) {
  const errors = [];
  if (!svg.trimStart().startsWith('<svg ')) {
    errors.push('Does not start with <svg');
  }
  if (!svg.trimEnd().endsWith('</svg>')) {
    errors.push('Does not end with </svg>');
  }
  if (/<script\b/i.test(svg)) {
    errors.push('Contains forbidden <script> tag');
  }
  if (/<foreignObject\b/i.test(svg)) {
    errors.push('Contains forbidden <foreignObject> tag');
  }
  if (/https?:\/\/(?!www\.w3\.org\/2000\/svg\b)/i.test(svg)) {
    errors.push('Contains external URL reference');
  }
  if (!svg.includes('data:font/woff2;base64,')) {
    errors.push('Missing base64-embedded JetBrains Mono font');
  }
  if (!svg.includes('prefers-reduced-motion: reduce')) {
    errors.push('Missing prefers-reduced-motion rule');
  }

  // Strip comments and style text before checking tag balance
  const stripped = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style>[\s\S]*?<\/style>/g, '<style></style>');

  const tagRe = /<\/?([a-zA-Z][\w:-]*)(?:\s[^<>]*?)?\/?>/g;
  const stack = [];
  let match;

  while ((match = tagRe.exec(stripped)) !== null) {
    const full = match[0];
    const tag = match[1];
    if (full.endsWith('/>')) continue;
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (top !== tag) {
        errors.push(`Mismatched closing tag </${tag}> (expected </${top ?? 'none'}>)`);
        break;
      }
    } else {
      stack.push(tag);
    }
  }

  if (stack.length > 0 && errors.length === 0) {
    errors.push(`Unclosed tag(s): ${stack.join(', ')}`);
  }

  // Check for unescaped ampersands outside valid entities
  const bodyOnly = stripped.replace(/<style><\/style>/g, '');
  const badAmp = bodyOnly.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g);
  if (badAmp) {
    errors.push(`Contains ${badAmp.length} unescaped '&' character(s)`);
  }

  return { filename, ok: errors.length === 0, errors };
}

async function main() {
  const files = (await fs.readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards/');
  }

  let failed = 0;
  for (const file of files) {
    const content = await fs.readFile(path.join(CARDS_DIR, file), 'utf8');
    const res = validateSvgXml(content, file);
    if (!res.ok) {
      failed++;
      console.error(`FAIL ${file}: ${res.errors.join('; ')}`);
    } else {
      const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
      console.log(`PASS ${file} (${kb} KB)`);
    }
  }

  const readme = await fs.readFile(README_PATH, 'utf8');
  const refs = Array.from(readme.matchAll(/(?:srcset|src)="(profile\/cards\/[^"]+\.svg)"/g)).map((m) => m[1]);
  for (const ref of refs) {
    try {
      await fs.access(path.join(ROOT, ref));
    } catch {
      failed++;
      console.error(`FAIL README.md references missing file: ${ref}`);
    }
  }

  if (failed > 0) {
    process.exit(1);
  }
  console.log(`\nAll ${files.length} SVG cards and ${refs.length} README image references passed validation.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
