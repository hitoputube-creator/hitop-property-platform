// 매물마다 카카오톡·블로그 공유 미리보기 이미지(1200x630)를 만든다.
// 하단 띠에는 항상 "하이탑부동산 031-949-8969"가 들어간다.
// 렌더링 도구(@resvg/resvg-js, sharp, pretendard 글꼴)는 GitHub Actions에서 OG_DEPS_DIR에 설치한다.
// 도구가 없으면(로컬 점검 등) null을 돌려주고, 페이지는 첫 사진이나 로고를 미리보기로 쓴다.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const W = 1200;
const H = 630;
const BAND = 96;
const C = {
  deep: '#12335a',
  blue: '#1d4f91',
  sky: '#cfe0f5',
  mint: '#8ff0c6',
  green: '#1f8f63',
  white: '#ffffff',
  ink: '#0f2a4a',
};

let toolsPromise;
const loadTools = async (rootDir) => {
  if (toolsPromise) return toolsPromise;
  toolsPromise = (async () => {
    const depsDir = process.env.OG_DEPS_DIR;
    if (!depsDir) return null;
    try {
      const req = createRequire(path.join(depsDir, 'package.json'));
      const { Resvg } = req('@resvg/resvg-js');
      let sharp = null;
      try { sharp = req('sharp'); } catch { sharp = null; }
      const fontDir = path.join(depsDir, 'node_modules', 'pretendard', 'dist', 'public', 'static');
      const fontFiles = ['Pretendard-ExtraBold.otf', 'Pretendard-Bold.otf', 'Pretendard-SemiBold.otf']
        .map((f) => path.join(fontDir, f));
      const markPng = await readFile(path.join(rootDir, 'images', 'hitop-mark-gold.png'));
      return { Resvg, sharp, fontFiles, markUri: `data:image/png;base64,${markPng.toString('base64')}` };
    } catch (err) {
      console.warn(`[og] 미리보기 이미지 도구를 불러오지 못했어요: ${err.message}`);
      return null;
    }
  })();
  return toolsPromise;
};

const esc = (v = '') => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Pretendard 기준 대략적인 글자 폭(글자 크기 1 = 1em)
const charW = (ch) => {
  if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch)) return 0.94;
  if (/[0-9]/.test(ch)) return 0.64;
  if (/[A-Z]/.test(ch)) return 0.66;
  if (/[a-z]/.test(ch)) return 0.54;
  if (ch === ' ') return 0.27;
  if (ch === '-') return 0.5;
  if (/[·,.:/()~]/.test(ch)) return 0.36;
  return 0.8;
};
const textW = (s, size) => [...String(s)].reduce((a, ch) => a + charW(ch), 0) * size;

const wrap = (text, size, maxW, maxLines) => {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (textW(next, size) <= maxW) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = w;
    while (textW(cur, size) > maxW) {
      // 띄어쓰기 없이 긴 단어는 글자 단위로 자른다
      let cut = cur.length;
      while (cut > 1 && textW(cur.slice(0, cut), size) > maxW) cut -= 1;
      lines.push(cur.slice(0, cut));
      cur = cur.slice(cut);
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && textW(`${last}…`, size) > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
};

// 두 줄이면 두 줄 길이가 비슷해지도록 폭을 줄여 가며 다시 나눈다
const wrapBalanced = (text, size, maxW, maxLines) => {
  const base = wrap(text, size, maxW, maxLines);
  if (base.length !== 2 || base[1].endsWith('…')) return base;
  let best = base;
  for (let w = maxW - 10; w > maxW * 0.45; w -= 10) {
    const next = wrap(text, size, w, 3);
    if (next.length !== 2) break;
    best = next;
  }
  return best;
};

const fitSize = (text, start, min, maxW) => {
  let size = start;
  while (size > min && textW(text, size) > maxW) size -= 2;
  return size;
};

const sniffImage = (buf) => {
  if (!buf || buf.length < 12) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  return '';
};

const fetchPhoto = async (url, tools) => {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    let buf = Buffer.from(await res.arrayBuffer());
    let mime = sniffImage(buf);
    if (tools.sharp) {
      // 큰 사진은 줄이고(webp 등도) JPEG로 바꿔서 넣는다
      buf = await tools.sharp(buf).rotate().resize({ width: 900, height: 760, fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
      mime = 'image/jpeg';
    }
    if (!mime) return null;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
};

// 사진이 없을 때 오른쪽에 그리는 종류별 그림
const illustration = (kind, floorNo, totalFloors) => {
  const x0 = 640;
  const ground = 470;
  if (kind === 'land') {
    return `
  <g>
    <polygon points="${x0 + 20},${ground} ${x0 + 140},${ground - 170} ${x0 + 520},${ground - 170} ${x0 + 520},${ground}" fill="#2f7a55" opacity=".9"/>
    <polygon points="${x0 + 60},${ground - 10} ${x0 + 160},${ground - 150} ${x0 + 470},${ground - 150} ${x0 + 470},${ground - 10}" fill="none" stroke="${C.mint}" stroke-width="5" stroke-dasharray="16 12"/>
    <circle cx="${x0 + 315}" cy="${ground - 230}" r="44" fill="${C.white}"/>
    <circle cx="${x0 + 315}" cy="${ground - 230}" r="18" fill="${C.green}"/>
    <path d="M${x0 + 285} ${ground - 205} L${x0 + 315} ${ground - 120} L${x0 + 345} ${ground - 205} Z" fill="${C.white}"/>
  </g>`;
  }
  if (kind === 'factory') {
    return `
  <g>
    <polygon points="${x0 + 40},${ground} ${x0 + 40},${ground - 190} ${x0 + 160},${ground - 260} ${x0 + 160},${ground - 190} ${x0 + 280},${ground - 260} ${x0 + 280},${ground - 190} ${x0 + 400},${ground - 260} ${x0 + 400},${ground - 190} ${x0 + 500},${ground - 190} ${x0 + 500},${ground}" fill="#2a66b0"/>
    <rect x="${x0 + 420}" y="${ground - 330}" width="40" height="150" fill="#173f72"/>
    <rect x="${x0 + 90}" y="${ground - 120}" width="150" height="120" fill="${C.sky}"/>
    <g stroke="#9bb5d6" stroke-width="4">${[1, 2, 3, 4].map((i) => `<line x1="${x0 + 90}" y1="${ground - 120 + i * 24}" x2="${x0 + 240}" y2="${ground - 120 + i * 24}"/>`).join('')}</g>
    <rect x="${x0 + 290}" y="${ground - 150}" width="160" height="50" fill="${C.sky}" opacity=".9"/>
  </g>`;
  }
  // 상가·사무실·건물·주거: 층이 보이는 건물
  const floors = Math.max(3, Math.min(7, totalFloors || Math.max(4, floorNo || 0)));
  const fh = Math.min(70, Math.floor(330 / floors));
  const top = ground - floors * fh - 20;
  const hi = floorNo && floorNo >= 1 && floorNo <= floors ? floorNo : 0;
  let s = `<rect x="${x0 + 80}" y="${top}" width="360" height="${ground - top}" fill="#2a66b0"/>
  <rect x="${x0 + 66}" y="${top - 16}" width="388" height="20" rx="4" fill="#173f72"/>`;
  for (let i = 0; i < floors; i += 1) {
    const n = floors - i;
    const y = top + 14 + i * fh;
    const lit = n === hi;
    if (n === 1) {
      s += `<rect x="${x0 + 100}" y="${y}" width="320" height="${fh - 10}" fill="${lit ? C.mint : C.sky}"/>
      <rect x="${x0 + 230}" y="${y + 6}" width="60" height="${fh - 16}" fill="#e8f0fb"/>`;
    } else {
      s += `<rect x="${x0 + 100}" y="${y}" width="320" height="${fh - 18}" rx="3" fill="${lit ? C.mint : C.sky}" opacity="${lit ? 1 : 0.92}"/>`;
      for (let k = 1; k < 5; k += 1) s += `<line x1="${x0 + 100 + k * 64}" y1="${y}" x2="${x0 + 100 + k * 64}" y2="${y + fh - 18}" stroke="${lit ? C.green : '#ffffff'}" stroke-width="3"/>`;
    }
    if (lit) {
      const mid = y + (n === 1 ? fh - 10 : fh - 18) / 2;
      s += `<g><path d="M${x0 + 440} ${mid} l22 -18 h80 v36 h-80 z" fill="${C.green}"/><text x="${x0 + 502}" y="${mid + 8}" text-anchor="middle" font-family="Pretendard" font-weight="800" font-size="22" fill="#fff">${n}층</text></g>`;
    }
  }
  return `<g>${s}</g>`;
};

const kindOf = (listing) => {
  const c = `${listing.category1 || ''} ${listing.category2 || ''}`;
  if (/토지/.test(c)) return 'land';
  if (/공장|창고/.test(c)) return 'factory';
  return 'building';
};

/**
 * @param {object} p
 * @param {object} p.listing  정규화된 매물
 * @param {string} p.place    동 단위 위치 ("파주시 동패동")
 * @param {string} p.headline 큰 가격 줄 ("매매 7억 5,000만원")
 * @param {string} p.subline  보조 줄 ("보증금 5,000만원 / 월세 430만원 임차 중")
 * @param {string} p.badge    초록 칩 ("대출 없이 연 수익률 약 7.4%"), 없으면 ''
 * @param {number} p.floorNo  그림에 표시할 층(없으면 0)
 * @param {number} p.totalFloors 건물 지상 층수(모르면 0)
 * @param {string} p.rootDir
 * @returns {Promise<{buffer: Buffer, ext: string}|null>}
 */
export const renderOgImage = async ({ listing, place, headline, subline, badge, floorNo, totalFloors, rootDir }) => {
  const tools = await loadTools(rootDir);
  if (!tools) return null;

  const photo = await fetchPhoto((listing.imageUrls || [])[0], tools);
  const kind = kindOf(listing);
  const panelW = photo ? 600 : 640;
  const textX = 64;
  const maxTextW = panelW - textX - 48;

  const chipText = [place, listing.category2 || listing.category1].filter(Boolean).join(' · ');
  const chipSize = 24;
  const chipW = Math.min(maxTextW, textW(chipText, chipSize) + 40);

  const titleLines = wrapBalanced(String(listing.title || '하이탑부동산 매물').replace(/\s*·\s*/g, ' · '), 44, maxTextW, 2);
  const priceSize = fitSize(headline || '가격 상담', 60, 36, maxTextW - 50);
  const subSize = fitSize(subline || '', 26, 18, maxTextW);

  let y = 92;
  const parts = [];
  parts.push(`<rect x="${textX}" y="${y - 34}" width="${chipW}" height="48" rx="24" fill="${C.white}" opacity=".16"/>`);
  parts.push(`<text x="${textX + 20}" y="${y - 2}" font-family="Pretendard" font-weight="700" font-size="${chipSize}" fill="${C.sky}">${esc(chipText)}</text>`);
  y += 72;
  for (const line of titleLines) {
    parts.push(`<text x="${textX}" y="${y}" font-family="Pretendard" font-weight="800" font-size="44" fill="${C.white}">${esc(line)}</text>`);
    y += 56;
  }
  y += 26;
  parts.push(`<text x="${textX}" y="${y}" font-family="Pretendard" font-weight="800" font-size="${priceSize}" fill="${C.mint}">${esc(headline || '가격 상담')}</text>`);
  if (subline) {
    y += 46;
    parts.push(`<text x="${textX}" y="${y}" font-family="Pretendard" font-weight="600" font-size="${subSize}" fill="${C.sky}">${esc(subline)}</text>`);
  }
  if (badge) {
    const bSize = fitSize(badge, 26, 18, maxTextW - 40);
    const bW = textW(badge, bSize) + 44;
    const by = Math.min(y + 34, H - BAND - 70);
    parts.push(`<rect x="${textX}" y="${by}" width="${bW}" height="50" rx="25" fill="${C.green}"/>`);
    parts.push(`<text x="${textX + 22}" y="${by + 34}" font-family="Pretendard" font-weight="800" font-size="${bSize}" fill="${C.white}">${esc(badge)}</text>`);
  }

  const right = photo
    ? `<image href="${photo}" x="${panelW - 80}" y="0" width="${W - panelW + 80}" height="${H - BAND}" preserveAspectRatio="xMidYMid slice"/>
       <polygon points="0,0 ${panelW},0 ${panelW - 90},${H - BAND} 0,${H - BAND}" fill="url(#panel)"/>`
    : `<rect x="0" y="0" width="${W}" height="${H - BAND}" fill="url(#panel)"/>
       <ellipse cx="${640 + 260}" cy="476" rx="300" ry="16" fill="#0a1f38" opacity=".4"/>
       ${illustration(kind, floorNo, totalFloors)}
       <line x1="600" y1="470" x2="1180" y2="470" stroke="${C.sky}" stroke-width="4"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="panel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.deep}"/>
      <stop offset="1" stop-color="${C.blue}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${C.deep}"/>
  ${right}
  ${parts.join('\n  ')}
  <rect x="0" y="${H - BAND}" width="${W}" height="${BAND}" fill="${C.white}"/>
  <rect x="0" y="${H - BAND}" width="${W}" height="6" fill="${C.green}"/>
  <image href="${tools.markUri}" x="56" y="${H - BAND + 18}" width="64" height="64"/>
  <text x="136" y="${H - 34}" font-family="Pretendard" font-weight="800" font-size="38" fill="${C.ink}">하이탑부동산</text>
  <text x="${W - 56}" y="${H - 32}" text-anchor="end" font-family="Pretendard" font-weight="800" font-size="46" fill="${C.blue}">031-949-8969</text>
  <text x="${W - 56 - textW('031-949-8969', 46) - 26}" y="${H - 36}" text-anchor="end" font-family="Pretendard" font-weight="700" font-size="24" fill="#4a5d75">상담 전화</text>
</svg>`;

  const resvg = new tools.Resvg(svg, {
    fitTo: { mode: 'width', value: W },
    font: { fontFiles: tools.fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' },
  });
  const png = resvg.render().asPng();
  if (tools.sharp) {
    const jpg = await tools.sharp(png).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    return { buffer: jpg, ext: 'jpg' };
  }
  return { buffer: png, ext: 'png' };
};
