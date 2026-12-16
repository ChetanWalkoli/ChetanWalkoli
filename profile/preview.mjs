import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const PORT = Number(process.env.PORT || 4173);

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0'
};

function buildPreviewHtml(config, githubData, version) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);
  const v = `?v=${version}`;

  const renderStack = (mode) => {
    const projectRows = [];
    for (let i = 0; i < projects.length; i += 2) {
      const pair = projects.slice(i, i + 2).map((p, j) => `
        <a class="card-link half" href="${p.url}" target="_blank" rel="noreferrer">
          <img src="/profile/cards/project-${i + j + 1}-${mode}.svg${v}" alt="${p.name}" />
        </a>
      `).join('');
      projectRows.push(`<div class="row pair">${pair}</div>`);
    }

    const linkRow = links.map((l, i) => `
      <a class="card-link quarter" href="${l.url}" target="_blank" rel="noreferrer">
        <img src="/profile/cards/link-${i + 1}-${mode}.svg${v}" alt="${l.label}" />
      </a>
    `).join('');

    return `
      <div class="readme-sheet ${mode}">
        <img class="full" src="/profile/cards/header-${mode}.svg${v}" alt="Header (${mode})" />
        <img class="full" src="/profile/cards/about-${mode}.svg${v}" alt="About (${mode})" />
        <img class="full" src="/profile/cards/stack-${mode}.svg${v}" alt="Stack (${mode})" />
        <div class="row pair">
          <img class="half" src="/profile/cards/stats-${mode}.svg${v}" alt="Stats (${mode})" />
          <img class="half" src="/profile/cards/languages-${mode}.svg${v}" alt="Languages (${mode})" />
        </div>
        <img class="full" src="/profile/cards/streak-${mode}.svg${v}" alt="Streak (${mode})" />
        <img class="full" src="/profile/cards/projects-heading-${mode}.svg${v}" alt="Projects Heading (${mode})" />
        ${projectRows.join('\n')}
        <div class="row links">${linkRow}</div>
        <img class="full" src="/profile/cards/footer-${mode}.svg${v}" alt="Footer (${mode})" />
      </div>
    `;
  };

  const statusText = githubData
    ? `Live public GitHub data (${githubData.calendar?.totalContributions ?? 0} contributions, updated ${new Date(githubData.fetchedAt).toLocaleTimeString()})`
    : 'Using sample data (no profile/data/github.json)';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.username} — Profile SVG Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: #0d1117;
      color: #e6edf3;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      background: #161b22;
      border-bottom: 1px solid #30363d;
    }
    .sub { font-size: 11px; color: #8b949e; margin-top: 2px; }
    .tabs { display: flex; gap: 8px; align-items: center; }
    button {
      cursor: pointer;
      border: 1px solid #30363d;
      background: #21262d;
      color: #e6edf3;
      padding: 7px 14px;
      border-radius: 6px;
      font: inherit;
      font-size: 13px;
    }
    button.active {
      background: #e1141a;
      border-color: #ff5a5e;
      color: #fff;
    }
    button:disabled { opacity: 0.6; cursor: wait; }
    .stage {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 32px;
      padding: 28px 20px 64px;
    }
    .column {
      width: 100%;
      max-width: 896px;
    }
    .col-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #8b949e;
      margin-bottom: 10px;
    }
    .readme-sheet {
      width: 100%;
      padding: 24px;
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .readme-sheet.light {
      background: #ffffff;
      border: 1px solid #d0d7de;
    }
    .readme-sheet.dark {
      background: #0d1117;
      border: 1px solid #30363d;
    }
    .full { width: 100%; height: auto; display: block; }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      gap: 2%;
    }
    .row.pair .half { width: 49%; height: auto; display: block; }
    .row.pair .card-link.half { width: 49%; display: block; }
    .row.pair .card-link.half img { width: 100%; height: auto; display: block; }
    .row.links { gap: 2.66%; }
    .row.links .card-link.quarter { width: 23%; display: block; }
    .row.links .card-link.quarter img { width: 100%; height: auto; display: block; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div><strong>${config.username}</strong> — GitHub README Preview (896px width)</div>
      <div class="sub">${statusText}</div>
    </div>
    <div class="tabs">
      <button id="btn-refresh" onclick="refreshLive(this)">Refresh Live Data</button>
      <button id="btn-both" class="active" onclick="setMode('both')">Side by Side</button>
      <button id="btn-light" onclick="setMode('light')">Light Only</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark Only</button>
    </div>
  </div>
  <div class="stage">
    <div id="col-light" class="column">
      <div class="col-label">Light Mode (prefers-color-scheme: light)</div>
      ${renderStack('light')}
    </div>
    <div id="col-dark" class="column">
      <div class="col-label">Dark Mode (prefers-color-scheme: dark)</div>
      ${renderStack('dark')}
    </div>
  </div>
  <script>
    function setMode(mode) {
      document.getElementById('col-light').classList.toggle('hidden', mode === 'dark');
      document.getElementById('col-dark').classList.toggle('hidden', mode === 'light');
      for (const id of ['both', 'light', 'dark']) {
        document.getElementById('btn-' + id).classList.toggle('active', mode === id);
      }
    }
    async function refreshLive(btn) {
      btn.disabled = true;
      btn.textContent = 'Refreshing...';
      try {
        await fetch('/refresh', { method: 'POST' });
      } finally {
        location.reload();
      }
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (req.method === 'POST' && urlPath === '/refresh') {
      await execFileAsync(process.execPath, [path.join(__dirname, 'fetch.mjs')], { cwd: ROOT });
      await execFileAsync(process.execPath, [path.join(__dirname, 'render.mjs')], { cwd: ROOT });
      res.writeHead(200, { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (urlPath === '/' || urlPath === '/index.html') {
      const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
      let githubData = null;
      try {
        githubData = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
      } catch {
        // Optional
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...NO_CACHE_HEADERS });
      res.end(buildPreviewHtml(config, githubData, Date.now()));
      return;
    }

    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      const filePath = path.join(ROOT, safePath);
      if (!filePath.startsWith(path.join(ROOT, 'profile', 'cards'))) {
        res.writeHead(403, NO_CACHE_HEADERS);
        res.end('Forbidden');
        return;
      }
      const svg = await fs.readFile(filePath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', ...NO_CACHE_HEADERS });
      res.end(svg);
      return;
    }

    res.writeHead(404, NO_CACHE_HEADERS);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, NO_CACHE_HEADERS);
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
