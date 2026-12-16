export function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const n = parseInt(full, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  });
}

/**
 * Build 7 accent shades ordered from lightest-to-darkest luminance in light mode,
 * or darkest-to-lightest luminance in dark mode (so index 0..6 naturally flips).
 */
export function buildPortraitShades(theme, mode) {
  const [, s1, s2, s3, s4] = theme.squares;
  if (mode === 'light') {
    // s1 (very light) -> s2 -> s3 -> s4 -> deep shadow
    return [
      mixHex(theme.card, s1, 0.72),
      s1,
      s2,
      mixHex(s2, s3, 0.55),
      s3,
      s4,
      mixHex(s4, theme.text, 0.42)
    ];
  }
  // dark mode: deep shadow -> s1 -> s2 -> s3 -> s4 -> bright highlight
  return [
    mixHex(theme.squares[0], s1, 0.55),
    s1,
    mixHex(s1, s2, 0.55),
    s2,
    s3,
    s4,
    mixHex(s4, theme.text, 0.45)
  ];
}

export function wrapText(text, maxChars) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function truncateText(text, maxChars) {
  const s = String(text ?? '');
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 1))}…`;
}

export function renderSampleBadge({ x, y, theme }) {
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="96" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="7" y="7" width="8" height="8" rx="2" fill="${theme.squares[2]}"/>
      <text x="20" y="15" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="700" fill="${theme.secondary}">Sample data</text>
    </g>
  `;
}

export function buildSvgDocument({
  width,
  height,
  title,
  theme,
  fontCss,
  extraCss = '',
  defs = '',
  body
}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <defs>
    ${defs}
    <style>
      ${fontCss}
      text {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      ${extraCss}
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
          opacity: 1 !important;
          transform: none !important;
          stroke-dashoffset: 0 !important;
        }
      }
    </style>
  </defs>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}
