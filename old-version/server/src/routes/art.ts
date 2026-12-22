import { Router } from 'express';

const router = Router();

const PALETTES: Record<string, { bg1: string; bg2: string; accent: string; emoji: string }> = {
  biryani: { bg1: '#FFF0E0', bg2: '#FFD6B0', accent: '#FC8019', emoji: '🍲' },
  dosa: { bg1: '#FFF7D6', bg2: '#FFE299', accent: '#E8700F', emoji: '🥞' },
  roll: { bg1: '#FFEBE6', bg2: '#FFC5B8', accent: '#D94E28', emoji: '🌯' },
  momos: { bg1: '#EBF8F2', bg2: '#C5EEDB', accent: '#1BA672', emoji: '🥟' },
  thali: { bg1: '#FFF3E0', bg2: '#FFD8A8', accent: '#E67700', emoji: '🍱' },
  chaat: { bg1: '#FCE8F3', bg2: '#F9C6E2', accent: '#D6336C', emoji: '🥗' },
  coffee: { bg1: '#EFE6DD', bg2: '#D8C3B0', accent: '#6F4E37', emoji: '☕' },
  dessert: { bg1: '#FFF0F3', bg2: '#FFD0DC', accent: '#E5484D', emoji: '🍮' },
  curry: { bg1: '#FFF1E0', bg2: '#FFD2A6', accent: '#E8590C', emoji: '🍛' },
  noodles: { bg1: '#EEF2FF', bg2: '#D4DCFF', accent: '#3B82F6', emoji: '🍜' },
};

function hashStr(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

router.get('/:kind/:slug.svg', (req, res) => {
  const { kind, slug } = req.params;
  const cleanSlug = decodeURIComponent(slug).toLowerCase();

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (kind === 'avatar') {
    const colors = ['#FC8019', '#1BA672', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B'];
    const bg = colors[hashStr(cleanSlug) % colors.length];
    const initials = cleanSlug
      .split(/[-_\s]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || 'S')
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <rect width="120" height="120" rx="60" fill="${bg}"/>
  <circle cx="95" cy="25" r="22" fill="rgba(255,255,255,0.14)"/>
  <text x="60" y="72" text-anchor="middle" font-family="Plus Jakarta Sans, Inter, sans-serif" font-weight="700" font-size="42" fill="#FFFFFF">${initials || 'CP'}</text>
</svg>`;
    res.send(svg);
    return;
  }

  let matchedKey = 'curry';
  for (const key of Object.keys(PALETTES)) {
    if (cleanSlug.includes(key)) {
      matchedKey = key;
      break;
    }
  }
  const pal = PALETTES[matchedKey];
  const label = cleanSlug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 22);

  const isBanner = kind === 'restaurant';
  const w = isBanner ? 640 : 320;
  const h = isBanner ? 320 : 240;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${pal.bg1}"/>
      <stop offset="100%" stop-color="${pal.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <circle cx="${w * 0.85}" cy="${h * 0.22}" r="${h * 0.35}" fill="${pal.accent}" opacity="0.12"/>
  <circle cx="${w * 0.15}" cy="${h * 0.82}" r="${h * 0.28}" fill="${pal.accent}" opacity="0.1"/>
  <g transform="translate(${w / 2}, ${h * 0.44})">
    <circle cx="0" cy="0" r="${isBanner ? 58 : 46}" fill="#FFFFFF" opacity="0.88"/>
    <circle cx="0" cy="0" r="${isBanner ? 48 : 38}" fill="none" stroke="${pal.accent}" stroke-width="2.5" stroke-dasharray="6 4" opacity="0.45"/>
    <text x="0" y="${isBanner ? 18 : 14}" text-anchor="middle" font-size="${isBanner ? 52 : 42}">${pal.emoji}</text>
  </g>
  <rect x="${w * 0.12}" y="${h * 0.74}" width="${w * 0.76}" height="${isBanner ? 38 : 32}" rx="16" fill="#FFFFFF" opacity="0.82"/>
  <text x="${w / 2}" y="${h * 0.74 + (isBanner ? 24 : 21)}" text-anchor="middle" font-family="Plus Jakarta Sans, Inter, sans-serif" font-weight="700" font-size="${isBanner ? 16 : 13}" fill="#1B1B1F">${label}</text>
</svg>`;

  res.send(svg);
});

export default router;
