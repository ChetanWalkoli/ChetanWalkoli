import crypto from 'node:crypto';
import {
  buildPortraitShades,
  buildSvgDocument,
  escapeXml,
  renderSampleBadge,
  truncateText
} from './svg.mjs';
import { embedSubsetFontCss } from './fonts.mjs';
import { rasterizeWord5x7 } from './pixelFont.mjs';
import { renderIcon } from './icons.mjs';

const CYCLE = 12;

function delayClasses(count, step, offset = 0, name = 'pop') {
  const lines = [];
  for (let i = 0; i < count; i++) {
    const d = (offset + i * step).toFixed(3);
    lines.push(`.d${i} { animation: ${name} ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${d}s infinite both; }`);
  }
  return lines.join('\n');
}

const POP_KEYFRAMES = `
  @keyframes pop {
    0% { opacity: 0; transform: scale(0.35); }
    3% { opacity: 1; transform: scale(1.08); }
    5% { opacity: 1; transform: scale(1); }
    82% { opacity: 1; transform: scale(1); }
    87% { opacity: 0; transform: scale(0.45); }
    100% { opacity: 0; transform: scale(0.45); }
  }
`;

/**
 * 1. Header Card (1280 x 420)
 */
export async function renderHeaderCard({ config, portraitGrid, theme, mode }) {
  const width = 1280;
  const height = 420;
  const shades = buildPortraitShades(theme, mode);

  // Left: 40x40 portrait
  const portraitX = 36;
  const portraitY = 30;
  const cellPitch = 9;
  const cellSize = 7.5;
  const portraitSquares = [];

  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const level = portraitGrid[r][c];
      const x = (portraitX + c * cellPitch).toFixed(1);
      const y = (portraitY + r * cellPitch).toFixed(1);
      let fill = theme.squares[0];
      let opacityAttr = ' opacity="0.55"';
      if (level > 0) {
        // level 1..7 -> shades[0..6] in dark mode, flipped (shades[6..0]) in light mode
        const idx = mode === 'light' ? 7 - level : level - 1;
        fill = shades[idx];
        opacityAttr = '';
      }
      const bucket = Math.min(39, Math.floor((r + c) / 2));
      portraitSquares.push(
        `<rect class="p d${bucket}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="1.8" fill="${fill}"${opacityAttr}/>`
      );
    }
  }

  // Right: 5x7 pixel font name on a random contribution graph grid
  const word = rasterizeWord5x7(config.shortName || config.username || 'DEV');
  const gridCols = Math.max(41, word.cols + 4);
  const gridRows = 11;
  const padLeft = Math.floor((gridCols - word.cols) / 2);
  const padTop = 2;

  const rightX = 438;
  const maxRightW = 804;
  const namePitch = Math.min(19, Math.floor(maxRightW / gridCols));
  const nameSqSize = Number((namePitch * 0.82).toFixed(2));
  const gridWidth = gridCols * namePitch;
  const nameGridX = rightX + Math.floor((maxRightW - gridWidth) / 2);
  const nameGridY = 44;

  const bgCells = [];
  const letterCells = [];
  const clipRects = [];

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const x = (nameGridX + c * namePitch).toFixed(1);
      const y = (nameGridY + r * namePitch).toFixed(1);

      // Deterministic pseudo-random contribution graph level (0..3)
      const seed = (r * 73 + c * 137 + 19) % 23;
      const randLevel = seed < 11 ? 0 : seed < 17 ? 1 : seed < 21 ? 2 : 3;
      const randFill = theme.squares[randLevel];
      const bgBucket = Math.min(25, Math.floor((c / gridCols) * 25));

      bgCells.push(
        `<rect class="nbg nb${bgBucket}" x="${x}" y="${y}" width="${nameSqSize}" height="${nameSqSize}" rx="3" fill="${randFill}" opacity="0.22"/>`
      );

      const wr = r - padTop;
      const wc = c - padLeft;
      const isLetter = wr >= 0 && wr < word.rows && wc >= 0 && wc < word.cols && word.grid[wr][wc];
      if (isLetter) {
        const colBucket = Math.min(gridCols - 1, c);
        letterCells.push(
          `<rect class="nlet nl${colBucket}" x="${x}" y="${y}" width="${nameSqSize}" height="${nameSqSize}" rx="3" fill="${theme.squares[4]}"/>`
        );
        clipRects.push(
          `<rect x="${x}" y="${y}" width="${nameSqSize}" height="${nameSqSize}" rx="3"/>`
        );
      }
    }
  }

  const roleText = truncateText(config.role || 'Full stack developer', 64);
  const locationText = truncateText(config.location || '', 44);
  const handleText = `@${config.username || ''}`;

  const extraCss = `
    .p, .nbg, .nlet, .meta { transform-box: fill-box; transform-origin: center; }
    ${POP_KEYFRAMES}
    ${delayClasses(40, 0.025, 0.05, 'pop')}

    @keyframes bgGrid {
      0% { opacity: 0; transform: scale(0.4); }
      3% { opacity: 0.92; transform: scale(1); }
      10% { opacity: 0.88; }
      18% { opacity: 0.22; }
      82% { opacity: 0.22; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(0.5); }
    }
    ${Array.from({ length: 26 }, (_, i) =>
      `.nb${i} { animation: bgGrid ${CYCLE}s ease-out ${(i * 0.02).toFixed(3)}s infinite both; }`
    ).join('\n')}

    @keyframes letterIn {
      0% { opacity: 0; transform: scale(0.35); }
      3.5% { opacity: 1; transform: scale(1.12); }
      5.5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.45); }
      100% { opacity: 0; transform: scale(0.45); }
    }
    ${Array.from({ length: gridCols }, (_, c) => {
      const d = (0.68 + (c / Math.max(1, gridCols - 1)) * 1.15).toFixed(3);
      return `.nl${c} { animation: letterIn ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${d}s infinite both; }`;
    }).join('\n')}

    @keyframes lightSweep {
      0%, 17% { opacity: 0; transform: translateX(${nameGridX - 240}px) skewX(-18deg); }
      20% { opacity: 0.85; }
      30% { opacity: 0.85; }
      33% { opacity: 0; transform: translateX(${nameGridX + gridWidth + 140}px) skewX(-18deg); }
      100% { opacity: 0; transform: translateX(${nameGridX + gridWidth + 140}px) skewX(-18deg); }
    }
    .sweep-rect {
      animation: lightSweep ${CYCLE}s ease-in-out 0s infinite both;
    }

    @keyframes metaFade {
      0%, 4% { opacity: 0; transform: translateY(8px); }
      9% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      87% { opacity: 0; transform: translateY(6px); }
      100% { opacity: 0; transform: translateY(6px); }
    }
    .meta {
      animation: metaFade ${CYCLE}s ease-out 0.35s infinite both;
    }

    @media (prefers-reduced-motion: reduce) {
      .sweep-rect { display: none !important; }
      .nbg { opacity: 0.22 !important; }
    }
  `;

  const infoX = nameGridX;
  const infoY = nameGridY + gridRows * namePitch + 28;
  const allText = `${roleText}${locationText}${handleText}`;
  const fontCss = await embedSubsetFontCss(allText);

  const defs = `
    <clipPath id="name-clip">
      ${clipRects.join('\n')}
    </clipPath>
    <linearGradient id="sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="${mode === 'dark' ? '0.78' : '0.85'}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  `;

  const body = `
    <g id="portrait">
      ${portraitSquares.join('\n')}
    </g>
    <g id="name-grid">
      ${bgCells.join('\n')}
      ${letterCells.join('\n')}
      <g clip-path="url(#name-clip)">
        <rect class="sweep-rect" x="0" y="${nameGridY - 20}" width="180" height="${gridRows * namePitch + 40}" fill="url(#sweep-grad)"/>
      </g>
    </g>
    <g class="meta">
      <rect x="${infoX}" y="${infoY - 16}" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="${infoX + 20}" y="${infoY - 6}" font-size="18" font-weight="700" fill="${theme.text}">${escapeXml(roleText)}</text>

      <g transform="translate(${infoX}, ${infoY + 18})">
        <rect x="0" y="2" width="12" height="12" rx="2.5" fill="none" stroke="${theme.squares[3]}" stroke-width="1.8"/>
        <rect x="4" y="6" width="4" height="4" rx="1" fill="${theme.squares[3]}"/>
        <text x="20" y="13" font-size="14" font-weight="400" fill="${theme.secondary}">${escapeXml(locationText)}</text>
      </g>

      <text x="${infoX + gridWidth - 8}" y="${infoY + 31}" text-anchor="end" font-size="13" font-weight="700" fill="${theme.squares[3]}">${escapeXml(handleText)}</text>
    </g>
  `;

  return buildSvgDocument({
    width,
    height,
    title: `${config.username} profile header`,
    theme,
    fontCss,
    extraCss,
    defs,
    body
  });
}

/**
 * 2. About Card (1280 x 272) — git log --graph panel
 */
export async function renderAboutCard({ config, theme }) {
  const width = 1280;
  const commits = (config.about ?? []).slice(0, 4);
  const rowStep = 46;
  const startY = 98;
  const height = Math.max(230, startY + commits.length * rowStep + 22);

  const lineTop = startY;
  const lineBottom = startY + Math.max(0, commits.length - 1) * rowStep;
  const lineLen = Math.max(10, lineBottom - lineTop);

  let textCollector = `git log --graph --oneline ${config.username || ''}`;
  const commitRows = [];

  commits.forEach((item, idx) => {
    const message = String(item.message ?? '');
    const date = String(item.date ?? '');
    const hash = crypto.createHash('sha1').update(`${message}|${date}|${idx}`).digest('hex').slice(0, 7);
    const isHead = idx === 0;
    const y = startY + idx * rowStep;
    const headLabel = isHead ? '(HEAD -> main)' : '';
    textCollector += `${hash}${headLabel}${message}${date}`;

    const nodeFill = isHead ? theme.squares[4] : theme.squares[2];
    const msgX = isHead ? 286 : 162;
    const maxMsgChars = isHead ? 68 : 80;

    commitRows.push(`
      <g class="c-row c${idx}">
        ${isHead ? `<rect x="44" y="${y - 10}" width="20" height="20" rx="5" fill="${theme.squares[1]}" opacity="0.55"/>` : ''}
        <rect x="48" y="${y - 6}" width="12" height="12" rx="3" fill="${nodeFill}" stroke="${theme.card}" stroke-width="2"/>
        <text x="80" y="${y + 5}" font-size="15" font-weight="700" fill="${theme.squares[3]}">${escapeXml(hash)}</text>
        ${isHead ? `
          <rect x="156" y="${y - 12}" width="118" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.squares[2]}" stroke-width="1"/>
          <text x="215" y="${y + 3}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.squares[4]}">(HEAD -&gt; main)</text>
        ` : ''}
        <text x="${msgX}" y="${y + 5}" font-size="15" font-weight="400" fill="${theme.text}">${escapeXml(truncateText(message, maxMsgChars))}</text>
        <rect x="1116" y="${y - 11}" width="128" height="22" rx="5" fill="${theme.squares[0]}"/>
        <text x="1180" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondary}">${escapeXml(truncateText(date, 14))}</text>
      </g>
    `);
  });

  const extraCss = `
    .c-row { transform-box: fill-box; transform-origin: left center; }
    @keyframes drawLine {
      0% { stroke-dashoffset: ${lineLen}; opacity: 1; }
      14% { stroke-dashoffset: 0; opacity: 1; }
      82% { stroke-dashoffset: 0; opacity: 1; }
      87% { stroke-dashoffset: 0; opacity: 0; }
      100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
    }
    .branch-line {
      stroke-dasharray: ${lineLen};
      animation: drawLine ${CYCLE}s linear 0.15s infinite both;
    }
    @keyframes commitIn {
      0% { opacity: 0; transform: translateY(-8px); }
      4% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      87% { opacity: 0; transform: translateY(6px); }
      100% { opacity: 0; transform: translateY(6px); }
    }
    ${commits.map((_, i) =>
      `.c${i} { animation: commitIn ${CYCLE}s ease-out ${(0.18 + i * 0.32).toFixed(2)}s infinite both; }`
    ).join('\n')}
  `;

  const fontCss = await embedSubsetFontCss(textCollector);

  const body = `
    <g>
      <rect x="36" y="28" width="12" height="12" rx="3" fill="${theme.squares[4]}"/>
      <rect x="53" y="28" width="12" height="12" rx="3" fill="${theme.squares[2]}"/>
      <rect x="70" y="28" width="12" height="12" rx="3" fill="${theme.squares[1]}"/>
      <text x="96" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">git log --graph --oneline</text>
      <text x="1244" y="39" text-anchor="end" font-size="13" font-weight="400" fill="${theme.secondary}">${escapeXml(config.username || '')}/about</text>
      <line x1="36" y1="58" x2="1244" y2="58" stroke="${theme.border}" stroke-width="1"/>
    </g>
    ${commits.length > 1 ? `<line class="branch-line" x1="54" y1="${lineTop}" x2="54" y2="${lineBottom}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>` : ''}
    ${commitRows.join('\n')}
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'About commit log',
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 3. Stack Card (1280 x 244 or 396) — 8 square tiles per row, flipping in one by one
 */
export async function renderStackCard({ config, theme }) {
  const width = 1280;
  const tools = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(tools.length / cols));
  const tileSize = 137;
  const gap = 16;
  const startX = 36;
  const startY = 74;
  const height = startY + rows * tileSize + (rows - 1) * gap + 30;

  let textCollector = `STACK ${tools.length} tools`;
  const tiles = [];

  tools.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileSize + gap);
    const y = startY + r * (tileSize + gap);
    const label = truncateText(tool, 13);
    textCollector += label;

    const iconMarkup = renderIcon(tool, {
      x: 46,
      y: 28,
      size: 45,
      color: theme.squares[4]
    });

    tiles.push(`
      <g transform="translate(${x}, ${y})">
        <g class="tile t${idx}">
          <rect x="0" y="0" width="${tileSize}" height="${tileSize}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
          <rect x="10" y="10" width="7" height="7" rx="1.8" fill="${theme.squares[2]}"/>
          ${iconMarkup}
          <text x="${tileSize / 2}" y="112" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(label)}</text>
        </g>
      </g>
    `);
  });

  const extraCss = `
    .tile { transform-box: fill-box; transform-origin: center; }
    @keyframes flipIn {
      0% { opacity: 0; transform: scaleX(0.04) scaleY(0.9); }
      4% { opacity: 1; transform: scaleX(1.04) scaleY(1.02); }
      6.5% { opacity: 1; transform: scaleX(1) scaleY(1); }
      82% { opacity: 1; transform: scaleX(1) scaleY(1); }
      87% { opacity: 0; transform: scaleX(0.04) scaleY(0.9); }
      100% { opacity: 0; transform: scaleX(0.04) scaleY(0.9); }
    }
    ${tools.map((_, i) =>
      `.t${i} { animation: flipIn ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.1 + i * 0.08).toFixed(2)}s infinite both; }`
    ).join('\n')}
  `;

  const fontCss = await embedSubsetFontCss(textCollector);

  const body = `
    <g>
      <rect x="36" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="58" y="39" font-size="15" font-weight="700" fill="${theme.text}">STACK</text>
      <text x="1244" y="39" text-anchor="end" font-size="13" font-weight="400" fill="${theme.secondary}">${tools.length} tools</text>
    </g>
    ${tiles.join('\n')}
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'Tech stack',
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 4. Stats Card (630 x 340) — half width, towers of stacked squares on a log scale
 */
export async function renderStatsCard({ data, theme }) {
  const width = 630;
  const height = 340;
  const stats = data.stats ?? {};
  const metrics = [
    { label: 'Commits', value: Number(stats.commits ?? 0) },
    { label: 'PRs', value: Number(stats.prs ?? 0) },
    { label: 'Issues', value: Number(stats.issues ?? 0) },
    { label: 'Stars', value: Number(stats.stars ?? 0) },
    { label: 'Repos', value: Number(stats.repos ?? 0) }
  ];

  const MAX_LEVELS = 10;
  const sqSize = 16;
  const sqGap = 4;
  const pitch = sqSize + sqGap;
  const baseY = 286;
  const colWidth = 108;
  const startX = 45;

  let textCollector = 'STATS Sample data Commits PRs Issues Stars Repos 0123456789kM.';
  const columns = [];
  let animIndex = 0;

  metrics.forEach((m, colIdx) => {
    const valStr = String(m.value);
    textCollector += m.label + valStr;
    const centerX = startX + colIdx * (colWidth + 6) + colWidth / 2;
    const towerX = centerX - (sqSize * 2 + sqGap) / 2;

    // Log scale so small numbers (1, 2, 12) clearly show while large numbers fit cleanly
    const levels = m.value <= 0
      ? 1
      : Math.min(MAX_LEVELS, Math.max(1, Math.round(1 + Math.log10(m.value + 1) * 3.1)));

    const blocks = [];
    for (let lvl = 0; lvl < levels; lvl++) {
      const y = baseY - (lvl + 1) * pitch + sqGap;
      let fill = theme.squares[0];
      if (m.value > 0) {
        const shadeIdx = Math.min(4, 1 + Math.floor((lvl / Math.max(1, levels - 1)) * 3.4));
        fill = theme.squares[shadeIdx];
      }
      const dClass = `sb${animIndex++}`;
      blocks.push(`
        <rect class="s-blk ${dClass}" x="${towerX}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.2" fill="${fill}"/>
        <rect class="s-blk ${dClass}" x="${towerX + sqSize + sqGap}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.2" fill="${fill}"/>
      `);
    }

    const numY = baseY - levels * pitch - 8;
    const numDelayIdx = animIndex - 1;

    columns.push(`
      <g>
        <line x1="${centerX - 32}" y1="${baseY + 4}" x2="${centerX + 32}" y2="${baseY + 4}" stroke="${theme.border}" stroke-width="1.5"/>
        ${blocks.join('\n')}
        <text class="s-num sb${numDelayIdx}" x="${centerX}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(valStr)}</text>
        <text x="${centerX}" y="${baseY + 26}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.secondary}">${escapeXml(m.label)}</text>
      </g>
    `);
  });

  const extraCss = `
    .s-blk, .s-num { transform-box: fill-box; transform-origin: center; }
    @keyframes dropIn {
      0% { opacity: 0; transform: translateY(-28px) scale(0.8); }
      3.5% { opacity: 1; transform: translateY(2px) scale(1.03); }
      5.5% { opacity: 1; transform: translateY(0) scale(1); }
      82% { opacity: 1; transform: translateY(0) scale(1); }
      87% { opacity: 0; transform: translateY(10px) scale(0.6); }
      100% { opacity: 0; transform: translateY(10px) scale(0.6); }
    }
    ${Array.from({ length: animIndex }, (_, i) =>
      `.sb${i} { animation: dropIn ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.08 + i * 0.045).toFixed(3)}s infinite both; }`
    ).join('\n')}
  `;

  const fontCss = await embedSubsetFontCss(textCollector);

  const body = `
    <g>
      <rect x="30" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="50" y="39" font-size="15" font-weight="700" fill="${theme.text}">STATS</text>
      ${data.isSample ? renderSampleBadge({ x: width - 124, y: 22, theme }) : ''}
    </g>
    ${columns.join('\n')}
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'GitHub stats',
    theme,
    fontCss,
    extraCss,
    body
  });
}

function allocate100Squares(languages) {
  const top = languages.slice(0, 4);
  const restPct = languages.slice(4).reduce((s, l) => s + l.percent, 0);
  const entries = top.map((l) => ({ name: l.name, percent: l.percent }));
  if (restPct > 0.1) {
    entries.push({ name: 'Other', percent: restPct });
  }
  if (entries.length === 0) {
    return [{ name: 'No data', percent: 100, count: 100 }];
  }

  const totalPct = entries.reduce((s, e) => s + e.percent, 0) || 100;
  const raw = entries.map((e) => ({
    ...e,
    exact: (e.percent / totalPct) * 100
  }));

  let sum = 0;
  const counts = raw.map((e) => {
    const floor = Math.floor(e.exact);
    sum += floor;
    return { ...e, count: floor, rem: e.exact - floor };
  });

  const byRem = [...counts].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < 100 - sum; i++) {
    byRem[i % byRem.length].count += 1;
  }
  return counts.filter((c) => c.count > 0);
}

/**
 * 5. Languages Card (630 x 340) — half width, 10x10 grid where each square is 1%, with legend
 */
export async function renderLanguagesCard({ data, theme }) {
  const width = 630;
  const height = 340;
  const allocated = allocate100Squares(data.languages ?? []);

  // Order shades from strongest accent down to lightest
  const palette = [
    theme.squares[4],
    theme.squares[3],
    theme.squares[2],
    theme.squares[1],
    theme.squares[0]
  ];

  const cells = [];
  allocated.forEach((lang, langIdx) => {
    const color = palette[langIdx % palette.length];
    for (let k = 0; k < lang.count; k++) {
      cells.push(color);
    }
  });
  while (cells.length < 100) cells.push(theme.squares[0]);

  const gridX = 32;
  const gridY = 74;
  const sqSize = 20;
  const gap = 4;
  const pitch = sqSize + gap;

  const rects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const bucket = Math.floor(i / 2); // 50 smooth timing buckets
    rects.push(
      `<rect class="l-sq l${bucket}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${cells[i]}"/>`
    );
  }

  let textCollector = 'LANGUAGES 1% per square Sample data';
  const legendX = 304;
  const legendY = 92;
  const legendRows = [];

  allocated.forEach((lang, idx) => {
    const color = palette[idx % palette.length];
    const y = legendY + idx * 42;
    const pctStr = `${lang.percent.toFixed(1)}%`;
    const nameStr = truncateText(lang.name, 14);
    textCollector += nameStr + pctStr;

    legendRows.push(`
      <g class="leg lg${idx}">
        <rect x="${legendX}" y="${y}" width="16" height="16" rx="4" fill="${color}" stroke="${theme.border}" stroke-width="0.8"/>
        <text x="${legendX + 26}" y="${y + 13}" font-size="14" font-weight="700" fill="${theme.text}">${escapeXml(nameStr)}</text>
        <text x="598" y="${y + 13}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.secondary}">${escapeXml(pctStr)}</text>
      </g>
    `);
  });

  const extraCss = `
    .l-sq, .leg { transform-box: fill-box; transform-origin: center; }
    ${POP_KEYFRAMES}
    ${Array.from({ length: 50 }, (_, i) =>
      `.l${i} { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.06 + i * 0.028).toFixed(3)}s infinite both; }`
    ).join('\n')}
    @keyframes legIn {
      0% { opacity: 0; transform: translateX(10px); }
      4% { opacity: 1; transform: translateX(0); }
      82% { opacity: 1; transform: translateX(0); }
      87% { opacity: 0; transform: translateX(6px); }
      100% { opacity: 0; transform: translateX(6px); }
    }
    ${allocated.map((_, i) =>
      `.lg${i} { animation: legIn ${CYCLE}s ease-out ${(0.25 + i * 0.14).toFixed(2)}s infinite both; }`
    ).join('\n')}
  `;

  const fontCss = await embedSubsetFontCss(textCollector);

  const body = `
    <g>
      <rect x="30" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="50" y="39" font-size="15" font-weight="700" fill="${theme.text}">LANGUAGES</text>
      ${data.isSample ? renderSampleBadge({ x: width - 124, y: 22, theme }) : ''}
    </g>
    ${rects.join('\n')}
    ${legendRows.join('\n')}
    <text x="${legendX}" y="308" font-size="11" font-weight="400" fill="${theme.secondary}">1 square = 1% across public repos</text>
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'Top languages',
    theme,
    fontCss,
    extraCss,
    body
  });
}
