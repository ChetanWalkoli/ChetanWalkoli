import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { processPortraitGrid } from './lib/portrait.mjs';
import { buildSampleData } from './lib/sampleData.mjs';
import {
  renderAboutCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderStackCard,
  renderStatsCard
} from './lib/cardsTop.mjs';
import {
  renderFooterCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard
} from './lib/cardsBottom.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function pictureTag({ baseName, alt, width }) {
  const darkSrc = `profile/cards/${baseName}-dark.svg`;
  const lightSrc = `profile/cards/${baseName}-light.svg`;
  return `<picture>
    <source media="(prefers-color-scheme: dark)" srcset="${darkSrc}" />
    <source media="(prefers-color-scheme: light)" srcset="${lightSrc}" />
    <img src="${lightSrc}" alt="${escapeHtmlAttr(alt)}" width="${width}" />
  </picture>`;
}

function buildReadme(config) {
  const user = config.username || 'Developer';
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);

  const projectPairs = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((proj, j) => {
      const idx = i + j + 1;
      const pic = pictureTag({
        baseName: `project-${idx}`,
        alt: `${proj.name} — ${proj.description}`,
        width: '49%'
      });
      return `  <a href="${escapeHtmlAttr(proj.url)}">\n    ${pic.replaceAll('\n', '\n    ')}\n  </a>`;
    });
    projectPairs.push(`<p align="center">\n${pair.join('\n')}\n</p>`);
  }

  const linkButtons = links.map((link, i) => {
    const pic = pictureTag({
      baseName: `link-${i + 1}`,
      alt: `${link.label}: ${link.handle || link.url}`,
      width: '23%'
    });
    return `  <a href="${escapeHtmlAttr(link.url)}">\n    ${pic.replaceAll('\n', '\n    ')}\n  </a>`;
  });

  return `<p align="center">
  ${pictureTag({
    baseName: 'header',
    alt: `${user} profile header with pixel portrait and name`,
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'about',
    alt: `${user} recent git log timeline`,
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'stack',
    alt: `${user} tech stack tiles`,
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'stats',
    alt: `${user} GitHub statistics`,
    width: '49%'
  }).replaceAll('\n', '\n  ')}
  ${pictureTag({
    baseName: 'languages',
    alt: `${user} top programming languages`,
    width: '49%'
  }).replaceAll('\n', '\n  ')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'streak',
    alt: `${user} GitHub contribution calendar and streak`,
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'projects-heading',
    alt: 'Featured projects heading',
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>

${projectPairs.join('\n\n')}

<p align="center">
${linkButtons.join('\n')}
</p>

<p align="center">
  ${pictureTag({
    baseName: 'footer',
    alt: 'git push origin main — Everything up-to-date',
    width: '100%'
  }).replaceAll('\n', '\n  ')}
</p>
`;
}

async function loadGitHubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    console.log('No profile/data/github.json found; using sample data with "Sample data" label.');
    return buildSampleData(username);
  }
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGitHubData(config.username);

  const photoPath = path.resolve(ROOT, config.photo || 'profile/avatar.jpg');
  const portraitGrid = await processPortraitGrid(photoPath, config.photoCrop);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const modes = ['light', 'dark'];
  const writes = [];

  for (const mode of modes) {
    const theme = config.theme[mode];

    const jobs = [
      ['header', renderHeaderCard({ config, portraitGrid, theme, mode })],
      ['about', renderAboutCard({ config, theme })],
      ['stack', renderStackCard({ config, theme })],
      ['stats', renderStatsCard({ data, theme })],
      ['languages', renderLanguagesCard({ data, theme })],
      ['streak', (await import('./lib/cardsBottom.mjs')).renderStreakCard({ data, theme })],
      ['projects-heading', renderProjectsHeadingCard({ config, theme })],
      ['footer', renderFooterCard({ theme })]
    ];

    (config.projects ?? []).slice(0, 4).forEach((project, idx) => {
      jobs.push([`project-${idx + 1}`, renderProjectCard({ project, index: idx, theme })]);
    });

    (config.links ?? []).slice(0, 4).forEach((link, idx) => {
      jobs.push([`link-${idx + 1}`, renderLinkCard({ link, index: idx, theme })]);
    });

    for (const [name, svgPromise] of jobs) {
      const svg = await svgPromise;
      const outFile = path.join(CARDS_DIR, `${name}-${mode}.svg`);
      writes.push(fs.writeFile(outFile, svg, 'utf8'));
    }
  }

  await Promise.all(writes);
  await fs.writeFile(README_PATH, buildReadme(config), 'utf8');

  console.log(`Rendered ${writes.length} SVG cards into profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
