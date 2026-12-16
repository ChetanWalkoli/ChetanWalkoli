import * as simpleIcons from 'simple-icons';

const ALIASES = {
  'css3': 'css',
  'css': 'css',
  'html5': 'html5',
  'html': 'html5',
  'js': 'javascript',
  'javascript': 'javascript',
  'ts': 'typescript',
  'typescript': 'typescript',
  'nextjs': 'nextdotjs',
  'next.js': 'nextdotjs',
  'nodejs': 'nodedotjs',
  'node.js': 'nodedotjs',
  'node': 'nodedotjs',
  'tailwindcss': 'tailwindcss',
  'tailwind css': 'tailwindcss',
  'tailwind': 'tailwindcss',
  'expressjs': 'express',
  'express.js': 'express',
  'express': 'express',
  'mongodb': 'mongodb',
  'mysql': 'mysql',
  'postgresql': 'postgresql',
  'postgres': 'postgresql',
  'docker': 'docker',
  'git': 'git',
  'github': 'github',
  'figma': 'figma',
  'postman': 'postman',
  'react': 'react',
  'python': 'python',
  'instagram': 'instagram',
  'x': 'x',
  'twitter': 'x',
  'youtube': 'youtube',
  'vercel': 'vercel',
  'prisma': 'prisma',
  'redis': 'redis',
  'graphql': 'graphql',
  'linux': 'linux',
  'vite': 'vite',
  'vue': 'vuedotjs',
  'vuejs': 'vuedotjs',
  'c++': 'cplusplus',
  'cpp': 'cplusplus',
  'c#': 'csharp',
  'go': 'go',
  'rust': 'rust'
};

const LINE_ICONS = {
  java: `
    <path d="M9 17.5c-2.5.7-3.5 1.8-1.5 2.5 2.8 1 8.2.8 10.5-.4 1-.5.4-1.3-.9-1.6"/>
    <path d="M7.5 14.2c-1.8.6-1.2 1.8 1.2 2.2 2.8.4 6.6.2 8.4-.7"/>
    <path d="M7 10.5h8.2v2.8a4.1 4.1 0 0 1-8.2 0v-2.8Z"/>
    <path d="M15.2 11h1.5a1.5 1.5 0 0 1 0 3h-1.5"/>
    <path d="M10 3.5c1 1.4-1.2 2.2 0 4"/>
    <path d="M13 3.2c1 1.4-1.2 2.2 0 4"/>
  `,
  aws: `
    <path d="M6.8 14.5a3.5 3.5 0 0 1-.4-6.9 4.8 4.8 0 0 1 9.2-1.2A3.7 3.7 0 0 1 17.5 14.5H6.8Z"/>
    <path d="M5.2 17.5c4.2 2.6 9.4 2.6 13.6 0"/>
    <path d="M16.7 16.5l2.2.8-.6 2.2"/>
  `,
  linkedin: `
    <rect x="3.5" y="3.5" width="17" height="17" rx="3"/>
    <path d="M8 10.5v6"/>
    <circle cx="8" cy="7.5" r="0.9" fill="currentColor" stroke="none"/>
    <path d="M11.5 16.5v-6"/>
    <path d="M11.5 12.6a2.3 2.3 0 0 1 4.5.4v3.5"/>
  `,
  email: `
    <rect x="3" y="5.5" width="18" height="13" rx="2.5"/>
    <path d="M4.2 7l7.8 6 7.8-6"/>
  `,
  mail: `
    <rect x="3" y="5.5" width="18" height="13" rx="2.5"/>
    <path d="M4.2 7l7.8 6 7.8-6"/>
  `,
  globe: `
    <circle cx="12" cy="12" r="8.5"/>
    <path d="M3.8 12h16.4"/>
    <path d="M12 3.5a12.5 12.5 0 0 1 0 17 12.5 12.5 0 0 1 0-17Z"/>
  `,
  code: `
    <path d="M8.5 8 4 12l4.5 4"/>
    <path d="M15.5 8 20 12l-4.5 4"/>
    <path d="M13.5 6.5 10.5 17.5"/>
  `
};

function resolveSimpleIcon(name) {
  const lower = String(name ?? '').trim().toLowerCase();
  const slug = ALIASES[lower] ?? lower.replace(/[^a-z0-9]/g, '');
  if (!slug) return null;
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
  return simpleIcons[key] ?? null;
}

/**
 * Returns an SVG <g> containing either the simple-icons filled path or a clean 24x24 line icon,
 * scaled to `size` pixels at `(x, y)`.
 */
export function renderIcon(name, { x = 0, y = 0, size = 36, color }) {
  const lower = String(name ?? '').trim().toLowerCase();
  const si = resolveSimpleIcon(lower);
  const scale = (size / 24).toFixed(4);

  if (si) {
    return `<g transform="translate(${x}, ${y}) scale(${scale})">
      <path d="${si.path}" fill="${color}"/>
    </g>`;
  }

  const lineKey = Object.keys(LINE_ICONS).find((k) => lower === k || lower.includes(k));
  const inner = LINE_ICONS[lineKey ?? 'code'];
  return `<g transform="translate(${x}, ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" color="${color}">
    ${inner}
  </g>`;
}
