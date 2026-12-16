import {
  buildSvgDocument,
  escapeXml,
  renderSampleBadge,
  truncateText,
  wrapText
} from './svg.mjs';
import { embedSubsetFontCss } from './fonts.mjs';
import { renderIcon } from './icons.mjs';
import { computeCalendarMetrics } from './sampleData.mjs';

const CYCLE = 12;

function levelToSquareColor(level, count, theme) {
  if (count <= 0 || level === 'NONE') return theme.squares[0];
  if (level === 'FIRST_QUARTILE') return theme.squares[1];
  if (level === 'SECOND_QUARTILE') return theme.squares[2];
  if (level === 'THIRD_QUARTILE') return theme.squares[3];
  return theme.squares[4];
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function formatRange(start, end) {
  if (!start || !end) return 'No active days';
  if (start === end) return formatShortDate(start);
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  const sStr = s.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC'
  });
  const eStr = e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `${sStr} – ${eStr}`;
}

/**
 * 6. Streak Card (1280 x 320) — Full year graph + longest streak lights up day-by-day + stats beside
 */
export async function renderStreakCard({ data, theme }) {
  const width = 1280;
  const height = 320;
  const metrics = computeCalendarMetrics(data.calendar);
  const weeks = metrics.weeks.slice(-53);

  const gridX = 36;
  const gridY = 112;
  const sqSize = 12.5;
  const gap = 3;
  const pitch = sqSize + gap;

  let textCollector = 'STREAK Sample data Less More Total Contributions Current Streak Longest Streak days day — Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec';
  const baseSquares = [];
  const streakSquares = [];
  const monthLabels = [];
  let lastMonth = -1;
  let streakOrderIdx = 0;

  // Map longest streak dates in chronological order so they light up day-by-day
  const streakDateOrder = new Map();
  for (const day of metrics.flatDays) {
    if (metrics.longestStreak.dates.has(day.date)) {
      streakDateOrder.set(day.date, streakOrderIdx++);
    }
  }
  const totalStreakDays = Math.max(1, streakDateOrder.size);

  weeks.forEach((week, wIdx) => {
    const days = week.contributionDays ?? [];
    if (days[0]?.date) {
      const m = new Date(`${days[0].date}T00:00:00Z`).getUTCMonth();
      if (m !== lastMonth && wIdx < weeks.length - 2) {
        lastMonth = m;
        const mLabel = new Date(`${days[0].date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
        monthLabels.push(
          `<text x="${(gridX + wIdx * pitch).toFixed(1)}" y="${gridY - 12}" font-size="11" font-weight="400" fill="${theme.secondary}">${mLabel}</text>`
        );
      }
    }

    for (const day of days) {
      const row = day.weekday ?? 0;
      const x = (gridX + wIdx * pitch).toFixed(1);
      const y = (gridY + row * pitch).toFixed(1);
      const fill = levelToSquareColor(day.contributionLevel, day.contributionCount, theme);
      baseSquares.push(
        `<rect class="cal-sq cw${wIdx}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.6" fill="${fill}"/>`
      );

      if (streakDateOrder.has(day.date)) {
        const order = streakDateOrder.get(day.date);
        streakSquares.push(
          `<rect class="st-sq st${order}" x="${(Number(x) - 0.6).toFixed(1)}" y="${(Number(y) - 0.6).toFixed(1)}" width="${(sqSize + 1.2).toFixed(1)}" height="${(sqSize + 1.2).toFixed(1)}" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.3"/>`
        );
      }
    }
  });

  const totalText = String(metrics.totalContributions);
  const totalRange = formatRange(metrics.rangeStart, metrics.rangeEnd);
  const currentVal = `${metrics.currentStreak.count} ${metrics.currentStreak.count === 1 ? 'day' : 'days'}`;
  const currentRange = metrics.currentStreak.count > 0
    ? formatRange(metrics.currentStreak.startDate, metrics.currentStreak.endDate)
    : 'No active streak';
  const longestVal = `${metrics.longestStreak.count} ${metrics.longestStreak.count === 1 ? 'day' : 'days'}`;
  const longestRange = metrics.longestStreak.count > 0
    ? formatRange(metrics.longestStreak.startDate, metrics.longestStreak.endDate)
    : 'No streak yet';

  textCollector += `${totalText}${totalRange}${currentVal}${currentRange}${longestVal}${longestRange}`;

  const extraCss = `
    .cal-sq, .st-sq { transform-box: fill-box; transform-origin: center; }
    @keyframes calPop {
      0% { opacity: 0; transform: scale(0.3); }
      3% { opacity: 1; transform: scale(1.06); }
      5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.45); }
      100% { opacity: 0; transform: scale(0.45); }
    }
    ${weeks.map((_, w) =>
      `.cw${w} { animation: calPop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.05 + w * 0.017).toFixed(3)}s infinite both; }`
    ).join('\n')}

    @keyframes streakLit {
      0% { opacity: 0; transform: scale(0.4); }
      3% { opacity: 1; transform: scale(1.25); }
      5.5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(0.5); }
    }
    ${Array.from({ length: streakOrderIdx }, (_, i) => {
      const d = (1.1 + (i / totalStreakDays) * 1.35).toFixed(3);
      return `.st${i} { animation: streakLit ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${d}s infinite both; }`;
    }).join('\n')}
  `;

  const fontCss = await embedSubsetFontCss(textCollector);
  const panelX = 900;

  const body = `
    <g>
      <rect x="36" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="58" y="39" font-size="15" font-weight="700" fill="${theme.text}">CONTRIBUTION STREAK</text>
      ${data.isSample ? renderSampleBadge({ x: 758, y: 22, theme }) : ''}
    </g>

    ${monthLabels.join('\n')}
    ${baseSquares.join('\n')}
    ${streakSquares.join('\n')}

    <g transform="translate(36, 252)">
      <text x="0" y="11" font-size="11" fill="${theme.secondary}">Less</text>
      ${theme.squares.map((sq, idx) =>
        `<rect x="${36 + idx * 16}" y="1" width="12" height="12" rx="2.5" fill="${sq}"/>`
      ).join('\n')}
      <text x="${36 + 5 * 16 + 6}" y="11" font-size="11" fill="${theme.secondary}">More</text>
    </g>

    <line x1="878" y1="32" x2="878" y2="288" stroke="${theme.border}" stroke-width="1.2"/>

    <g transform="translate(${panelX}, 40)">
      <rect x="0" y="0" width="344" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="14" y="16" width="8" height="40" rx="2.5" fill="${theme.squares[2]}"/>
      <text x="34" y="27" font-size="11" font-weight="700" fill="${theme.secondary}">TOTAL CONTRIBUTIONS</text>
      <text x="34" y="54" font-size="22" font-weight="700" fill="${theme.text}">${escapeXml(totalText)}</text>
      <text x="330" y="52" text-anchor="end" font-size="11" fill="${theme.secondary}">${escapeXml(totalRange)}</text>

      <rect x="0" y="84" width="344" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="14" y="100" width="8" height="40" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="34" y="111" font-size="11" font-weight="700" fill="${theme.secondary}">CURRENT STREAK</text>
      <text x="34" y="138" font-size="22" font-weight="700" fill="${theme.text}">${escapeXml(currentVal)}</text>
      <text x="330" y="136" text-anchor="end" font-size="11" fill="${theme.secondary}">${escapeXml(currentRange)}</text>

      <rect x="0" y="168" width="344" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1.2"/>
      <rect x="14" y="184" width="8" height="40" rx="2.5" fill="${theme.squares[4]}"/>
      <text x="34" y="195" font-size="11" font-weight="700" fill="${theme.squares[4]}">LONGEST STREAK</text>
      <text x="34" y="222" font-size="22" font-weight="700" fill="${theme.squares[4]}">${escapeXml(longestVal)}</text>
      <text x="330" y="220" text-anchor="end" font-size="11" fill="${theme.secondary}">${escapeXml(longestRange)}</text>
    </g>
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'Contribution streak',
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 7a. Projects Heading Card (1280 x 84)
 */
export async function renderProjectsHeadingCard({ config, theme }) {
  const width = 1280;
  const height = 84;
  const count = (config.projects ?? []).length;
  const label = `${count} featured repositories`;
  const fontCss = await embedSubsetFontCss(`PROJECTS ${label}`);

  const gridSquares = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const shade = theme.squares[1 + ((r + c) % 4)];
      gridSquares.push(
        `<rect class="ph p${idx}" x="${36 + c * 13}" y="${29 + r * 13}" width="10" height="10" rx="2.4" fill="${shade}"/>`
      );
    }
  }

  const extraCss = `
    .ph { transform-box: fill-box; transform-origin: center; }
    @keyframes pop {
      0% { opacity: 0; transform: scale(0.35); }
      4% { opacity: 1; transform: scale(1.1); }
      6% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.45); }
      100% { opacity: 0; transform: scale(0.45); }
    }
    ${Array.from({ length: 8 }, (_, i) =>
      `.p${i} { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.08 + i * 0.08).toFixed(2)}s infinite both; }`
    ).join('\n')}
  `;

  const body = `
    ${gridSquares.join('\n')}
    <text x="104" y="47" font-size="16" font-weight="700" fill="${theme.text}">PROJECTS</text>
    <text x="1244" y="47" text-anchor="end" font-size="13" font-weight="400" fill="${theme.secondary}">${escapeXml(label)}</text>
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'Projects heading',
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 7b. Individual Project Card (630 x 210)
 */
export async function renderProjectCard({ project, index, theme }) {
  const width = 630;
  const height = 210;
  const name = truncateText(project.name ?? 'repo', 26);
  const descLines = wrapText(project.description ?? '', 52).slice(0, 2);
  const lang = project.language ?? 'Code';
  const tags = (project.tags ?? []).slice(0, 3);

  let textCollector = `${name}${descLines.join('')}${lang}${tags.join('')}↗`;
  const fontCss = await embedSubsetFontCss(textCollector);

  // Decorative 4x2 square cluster in top-right
  const deco = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c;
      deco.push(
        `<rect class="pj d${i}" x="${510 + c * 14}" y="${30 + r * 14}" width="11" height="11" rx="2.5" fill="${theme.squares[1 + ((i + index) % 4)]}"/>`
      );
    }
  }

  let tagX = 598;
  const tagEls = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = truncateText(tags[i], 14);
    const w = Math.max(54, t.length * 8 + 20);
    tagX -= w;
    tagEls.push(`
      <g class="pj d${i + 3}">
        <rect x="${tagX}" y="156" width="${w}" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${tagX + w / 2}" y="172" text-anchor="middle" font-size="11" font-weight="700" fill="${theme.secondary}">${escapeXml(t)}</text>
      </g>
    `);
    tagX -= 8;
  }

  const extraCss = `
    .pj { transform-box: fill-box; transform-origin: center; }
    @keyframes pop {
      0% { opacity: 0; transform: scale(0.45); }
      4% { opacity: 1; transform: scale(1.06); }
      6.5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(0.5); }
    }
    ${Array.from({ length: 8 }, (_, i) =>
      `.d${i} { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.12 + index * 0.1 + i * 0.08).toFixed(2)}s infinite both; }`
    ).join('\n')}
  `;

  const body = `
    <g>
      <rect class="pj d0" x="32" y="30" width="24" height="24" rx="6" fill="${theme.squares[3]}"/>
      <rect class="pj d1" x="39" y="37" width="10" height="10" rx="2.5" fill="${theme.card}"/>
      <text x="68" y="48" font-size="20" font-weight="700" fill="${theme.text}">${escapeXml(name)}</text>
      ${deco.join('\n')}
      <text x="598" y="48" text-anchor="end" font-size="16" font-weight="700" fill="${theme.squares[3]}">↗</text>
    </g>

    <g>
      ${descLines.map((line, i) =>
        `<text x="32" y="${96 + i * 24}" font-size="14" font-weight="400" fill="${theme.secondary}">${escapeXml(line)}</text>`
      ).join('\n')}
    </g>

    <line x1="32" y1="144" x2="598" y2="144" stroke="${theme.border}" stroke-width="1"/>

    <g>
      <rect class="pj d2" x="32" y="162" width="12" height="12" rx="3" fill="${theme.squares[4]}"/>
      <text x="52" y="173" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(lang)}</text>
      ${tagEls.join('\n')}
    </g>
  `;

  return buildSvgDocument({
    width,
    height,
    title: `${name} project card`,
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 8. Link Button Card (296 x 96)
 */
export async function renderLinkCard({ link, index, theme }) {
  const width = 296;
  const height = 96;
  const label = truncateText(link.label ?? 'Link', 14);
  const handle = truncateText(link.handle ?? '', 22);
  const fontCss = await embedSubsetFontCss(`${label}${handle}↗`);

  const iconSvg = renderIcon(link.icon || link.label, {
    x: 34,
    y: 34,
    size: 28,
    color: theme.squares[4]
  });

  const extraCss = `
    .lk { transform-box: fill-box; transform-origin: center; }
    @keyframes pop {
      0% { opacity: 0; transform: scale(0.45); }
      4% { opacity: 1; transform: scale(1.06); }
      6.5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(0.5); }
    }
    .lk0 { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.1 + index * 0.14).toFixed(2)}s infinite both; }
    .lk1 { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.22 + index * 0.14).toFixed(2)}s infinite both; }
    .lk2 { animation: pop ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.34 + index * 0.14).toFixed(2)}s infinite both; }
  `;

  const body = `
    <g class="lk lk0">
      <rect x="22" y="22" width="52" height="52" rx="11" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
      ${iconSvg}
    </g>
    <text x="88" y="44" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(label)}</text>
    <text x="88" y="66" font-size="11.5" font-weight="400" fill="${theme.secondary}">${escapeXml(handle)}</text>
    <rect class="lk lk1" x="262" y="22" width="10" height="10" rx="2.5" fill="${theme.squares[2]}"/>
    <rect class="lk lk2" x="262" y="36" width="10" height="10" rx="2.5" fill="${theme.squares[4]}"/>
  `;

  return buildSvgDocument({
    width,
    height,
    title: `${label} link`,
    theme,
    fontCss,
    extraCss,
    body
  });
}

/**
 * 9. Footer Card (1280 x 146) — "git push origin main", bar of squares filling up, "Everything up-to-date"
 */
export async function renderFooterCard({ theme }) {
  const width = 1280;
  const height = 146;
  const cmd = 'git push origin main';
  const status = 'Everything up-to-date';
  const fontCss = await embedSubsetFontCss(`$ ${cmd} ${status} 100% main`);

  const count = 48;
  const startX = 36;
  const sqSize = 18;
  const gap = 7.2;
  const barY = 66;

  const baseSquares = [];
  const fillSquares = [];

  for (let i = 0; i < count; i++) {
    const x = (startX + i * (sqSize + gap)).toFixed(1);
    const shade = theme.squares[1 + Math.min(3, Math.floor((i / (count - 1)) * 3.99))];
    baseSquares.push(
      `<rect x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="4" fill="${theme.squares[0]}"/>`
    );
    fillSquares.push(
      `<rect class="ft f${i}" x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="4" fill="${shade}"/>`
    );
  }

  const extraCss = `
    .ft, .ft-done { transform-box: fill-box; transform-origin: center; }
    @keyframes fillSq {
      0% { opacity: 0; transform: scale(0.4); }
      3% { opacity: 1; transform: scale(1.1); }
      5% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      87% { opacity: 0; transform: scale(0.45); }
      100% { opacity: 0; transform: scale(0.45); }
    }
    ${Array.from({ length: count }, (_, i) =>
      `.f${i} { animation: fillSq ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) ${(0.22 + i * 0.036).toFixed(3)}s infinite both; }`
    ).join('\n')}

    @keyframes doneIn {
      0%, 16% { opacity: 0; transform: translateY(5px); }
      20% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      87% { opacity: 0; transform: translateY(5px); }
      100% { opacity: 0; transform: translateY(5px); }
    }
    .ft-done {
      animation: doneIn ${CYCLE}s ease-out 0s infinite both;
    }
  `;

  const body = `
    <g>
      <text x="36" y="44" font-size="16" font-weight="700" fill="${theme.squares[4]}">$</text>
      <text x="54" y="44" font-size="16" font-weight="700" fill="${theme.text}">${cmd}</text>
      <text x="1244" y="44" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondary}">main</text>
    </g>

    ${baseSquares.join('\n')}
    ${fillSquares.join('\n')}

    <g class="ft-done">
      <rect x="36" y="106" width="12" height="12" rx="3" fill="${theme.squares[4]}"/>
      <text x="56" y="117" font-size="14" font-weight="700" fill="${theme.text}">${status}</text>
      <text x="1244" y="117" text-anchor="end" font-size="13" font-weight="700" fill="${theme.squares[3]}">100%</text>
    </g>
  `;

  return buildSvgDocument({
    width,
    height,
    title: 'Footer git push',
    theme,
    fontCss,
    extraCss,
    body
  });
}
