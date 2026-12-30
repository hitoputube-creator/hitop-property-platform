// 산업단지 종합정보(industrial-parks.html)와 단지별 페이지(park/*.html)를 만든다.
// 자료: data/parks.json, data/park-companies.json · 머리글/바닥글: info.html
// 실행: node scripts/build-park-pages.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFile(path.join(root, f), 'utf8');
const SITE = 'https://hitoprealty.com';
const TEL = '031-949-8969';
const KAKAO = 'https://open.kakao.com/o/snAYglwi';
const V = '20261230k';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => Number(n).toLocaleString('ko-KR');
const py = (m2) => m2 / 3.305785;
const pyText = (m2) => { const p = py(m2); return p >= 10000 ? `약 ${(p / 10000).toFixed(1).replace(/\.0$/, '')}만평` : `약 ${num(Math.round(p / 100) * 100)}평`; };
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

const data = JSON.parse(await read('data/parks.json'));
const comp = JSON.parse(await read('data/park-companies.json'));
const info = await read('info.html');
const cut = (a, b) => info.slice(info.indexOf(a), info.indexOf(b));
const abs = (s) => s.replace(/href="(listings|info|forms|write-consult|admin)\.html/g, 'href="/$1.html');
const header = abs(cut('    <header class="site-header">', '    <section class="info-hero-v2">'));
const parkHeader = header.replace(/ aria-current="page"/g, '').replace('<a href="/industrial-parks.html">', '<a href="/industrial-parks.html" aria-current="page">');
if (parkHeader === header) throw new Error('info.html 상단 메뉴에서 산업단지를 찾지 못했습니다');
const footer = abs(info.slice(info.indexOf('    <footer class="site-footer-v2">'), info.indexOf('    </footer>') + 14));
if (header.length < 500 || footer.length < 500) throw new Error('info.html 머리글/바닥글을 찾지 못했습니다');

// 약도 좌표: 파주시 산업단지 위치도(images/parks/paju-parks-overview.jpg) 기준. [x, y, 이름표 위치]
const POS = {
  문발1: [195, 1292, 2, -28, 'middle'], 문발2: [226, 1308, 26, 12], '출판문화정보 국가산단': [125, 1376, 26, 12], 오산: [655, 1105, 26, 12],
  '탄현 국가산단': [292, 858, -26, -16, 'end'], 금파: [672, 432, 26, 12], 탄현: [140, 1015, 26, 12], LCD: [385, 932, 26, 14], 월롱: [447, 842, -24, 20, 'end'],
  당동: [448, 690, -24, -14, 'end'], 선유: [555, 720, 26, 12], 신촌: [142, 1286, -24, 12, 'end'], 축현: [322, 964, 0, 48, 'middle'], 적성: [908, 225, 26, 12],
  법원1: [792, 812, 26, 24], 법원2: [732, 790, 0, -26, 'middle'], 축현2: [300, 896, -26, 12, 'end'], 스튜디오시티: [430, 808, -24, -14, 'end'],
  콘텐츠월드: [700, 328, 26, 12], 센트럴밸리: [509, 945, 26, 12],
};
const SHORT = { '출판문화정보 국가산단': '출판문화정보', '희망프로젝트 2단계': '희망프로젝트 2단계', 콘텐츠월드: '콘텐츠월드(파평산업단지)' };
// 지도 위 이름은 길면 두 줄로
const PIN = { 콘텐츠월드: (dx) => `콘텐츠월드<tspan x="${dx}" dy="1.25em" style="font-size:.8em">(파평산업단지)</tspan>` };
const FULL = (n) => ({ '출판문화정보 국가산단': '파주출판문화정보 국가산업단지', '탄현 국가산단': '파주탄현 중소기업전용 국가산업단지', LCD: '파주LCD산업단지', 센트럴밸리: '파주 센트럴밸리 산업단지', 운정테크노밸리: '운정테크노밸리 산업단지', 캠프스탠턴: '캠프스탠턴 산업단지', '희망프로젝트 2단계': '파주 희망프로젝트 2단계 산업단지', 스튜디오시티: '파주 스튜디오시티 산업단지', 콘텐츠월드: '파주 콘텐츠월드(파평산업단지)' }[n] || `파주 ${n}산업단지`);

const KIND = [
  ['식품', /식료품|식품/], ['인쇄·출판', /인쇄|출판/], ['화학·화장품', /화학/], ['플라스틱', /플라스틱/], ['금속', /금속/],
  ['전자·전기', /전자|전기/], ['기계', /기계/], ['가구·목재', /가구|목재/], ['창고·물류', /창고|물류/], ['영상·방송', /영상·오디오|방송/],
];
const kindsOf = (name, P) => {
  if (name === '오산') return ['인쇄·출판'];
  const t = (P.industries || []).map((i) => i.name.replace(/\([^)]*\)/g, ''));
  return KIND.filter(([, r]) => t.some((x) => r.test(x) && !/비금속/.test(x) || (r.source === '플라스틱' && /플라스틱/.test(x)))).map(([k]) => k);
};
const stateOf = (P) => (/계획/.test(P.status) ? '계획 중' : /조성/.test(P.status) ? '조성 중' : '준공');
const areaOf = (P) => (P.location.match(/파주시\s+([가-힣]+[읍면동])/) || [])[1] || '';

const norm = (s) => String(s || '').normalize('NFKC').replace(/\s|[()·-]/g, '').replace(/^파주(시)?/, '').replace(/일반산업단지|국가산업단지|산업단지|산단/g, '');
const ALIAS = { '탄현 국가산단': ['탄현중소기업전용', '탄현국가', '탄현중소기업전용국가'], 선유: ['첨단선유지구'], 탄현: ['탄현', '탄현일반', '탄현통일'], 월롱: ['월롱첨단', '월롱'], 문발1: ['문발1', '문발제1'], 문발2: ['문발2', '문발제2'], '출판문화정보 국가산단': ['출판문화정보', '출판문화정보국가', '출판도시'], 스튜디오시티: ['스튜디오시티', '월롱2'], 콘텐츠월드: ['콘텐츠월드', '파평'], 당동: ['당동', '당동임대'], LCD: ['LCD', '엘씨디'] };
const companiesOf = (n) => comp.items.filter((c) => (ALIAS[n] || [n]).map(norm).includes(norm(c.park))).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

// 등록공장 업종명을 큰 묶음으로 나눈다(앞에서부터 먼저 맞는 묶음).
const GROUP = [
  ['인쇄·제책', /인쇄(?!잉크)(?!용)|제책|제판|신문 발행/], ['종이', /종이|골판지|판지|원지/], ['화장품', /화장품/],
  ['화학', /화학|접착제|잉크|염료|세제|합성수지|도료|의약|가스 제조|수소|살균|광택제|연료/], ['식품', /식품|육류|곡물|장류|식료|과자|커피|빵|수산/],
  ['플라스틱·고무', /플라스틱|고무|폴리스티렌/], ['가구·목재', /가구|목재|제재업/], ['금속', /금속|주물|주조|압연|금형|철물|도장|피막|스프링|철강|제련|야금/],
  ['기계·장비', /기계|펌프|여과기|승강기|송풍기|열교환기|밸브|로봇|장비 제조|공기 조화|분사기|공구/],
  ['전자·전기', /반도체|디스플레이|전자|음향|통신|주변기기|컴퓨터|조명|전기|액정|표시장치/],
];
const groupsOf = (list) => {
  const m = new Map();
  for (const c of list) { const s = c.industry.replace(/ 외 \d+ 종/, ''); const g = (GROUP.find(([, r]) => r.test(s)) || ['기타'])[0]; m.set(g, (m.get(g) || 0) + 1); }
  return [...m].sort((a, b) => (a[0] === '기타') - (b[0] === '기타') || b[1] - a[1]);
};

const smooth = (t) => { const p = t.split(' ').map((x) => x.split(',').map(Number)); let d = `M${p[0]}`; for (let i = 1; i < p.length - 1; i += 1) d += `Q${p[i]} ${(p[i][0] + p[i + 1][0]) >> 1} ${(p[i][1] + p[i + 1][1]) >> 1}`; return `${d}L${p[p.length - 1]}`; };
const LAND = smooth('105,1450 85,1420 95,1250 70,1160 50,1060 75,960 95,835 200,785 290,745 330,690 315,610 290,560 345,510 430,480 520,540 600,490 632,380 600,300 585,270 640,240 655,180 700,150 790,180 835,230 850,110 940,160 990,185 1110,85 1190,95 1230,190 1140,310 1080,380 1105,430 1060,500 1055,640 1000,740 990,800 950,810 890,900 910,960 1005,1050 995,1120 920,1210 880,1320 760,1285 690,1310 580,1320 520,1290 490,1350 470,1400 380,1410 290,1400 200,1430 140,1475 105,1450');
const ROADS = ['92,1500 108,1440 126,1330 125,1230 120,1160 93,1080 95,1000 120,880 170,850 260,830 310,795 390,770 405,715 370,690 340,650 335,600 355,560', '355,560 420,610 480,655 490,770 498,900 490,1000 480,1080 505,1160 540,1225 620,1275 690,1340 720,1400 728,1500', '480,655 500,610 575,585 612,530 632,470 642,340 690,300 760,255 850,240 890,180 1000,185 1090,185 1170,110 1240,60'].map(smooth);
const HW = smooth('402,765 430,900 465,1010 455,1060 480,1130 515,1250 520,1350 570,1440 600,1500');
const mapSvg = (names, { on = '', link = false, cls = '' } = {}) => {
  const pins = Object.entries(POS).map(([n, [x, y, dx, dy, a = 'start']]) => {
    const body = `<circle class="hit" r="30"/><circle class="dot" r="14"/><text x="${dx}" y="${dy}" text-anchor="${a}">${PIN[n] ? PIN[n](dx) : SHORT[n] || n}</text>`;
    const at = `class="pin${n === on ? ' on' : ''}${data.parks[n].progress ? ' live' : ''}" data-n="${n}" transform="translate(${x} ${y})"`;
    return [n === on, link ? `<a href="/park/${data.parks[n].slug}.html" aria-label="${FULL(n)}" ${at}>${body}</a>` : `<g ${at}>${body}</g>`];
  }).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('');
  return `<svg class="gmap ${cls}" viewBox="${link ? '-70 110 1140 1390' : '-110 50 1360 1450'}" role="${link ? 'group' : 'img'}" aria-label="파주 산업단지 위치 약도${on ? `, ${FULL(on)} 표시` : ''}"><path class="land" d="${LAND}Z"/><g class="road">${ROADS.map((d) => `<path d="${d}"/>`).join('')}<path class="hw" d="${HW}"/></g><g class="rn"><text x="135" y="1190">자유로</text><text x="560" y="1215">1번국도</text><text x="560" y="300" text-anchor="end">37번국도</text><text x="535" y="1400">서울문산고속도로</text></g>${pins}</svg>`;
};

const shell = ({ title, desc, url, image, body, ld, script = '' }) => `<!doctype html>
<!-- 자동 생성 파일입니다. 내용은 data/parks.json, 모양은 scripts/build-park-pages.mjs에서 고치세요. -->
<html lang="ko">
  <head>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-Z8XP3W0Z8G"></script>
    <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-Z8XP3W0Z8G');</script>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(title)} | 하이탑부동산</title>
    <meta name="description" content="${esc(desc)}" />
    <meta name="robots" content="index,follow" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" href="/favicon.ico?v=gold1" sizes="any" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="하이탑부동산" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(desc)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta name="twitter:card" content="summary_large_image" />
    ${jsonLd(ld)}
    <link rel="preconnect" href="https://cdn.jsdelivr.net" />
    <link href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css" rel="stylesheet" />
    <link rel="stylesheet" href="/style.css?v=20261224-side1" />
    <link rel="stylesheet" href="/guide/guide.css?v=${V}" />
    <link rel="stylesheet" href="/park/park.css?v=${V}" />
  </head>
  <body class="guide-page">
${/\/(industrial-parks\.html|park\/)/.test(url) ? parkHeader : header}
${body}
${footer}
    <script src="/app.js?v=20261228-land1"></script>${script}
  </body>
</html>
`;
const OG = `${SITE}/images/guide/paju-parks.png`;
const cta = (h, p) => `<section class="g-cta" aria-label="상담 안내">
        <div class="cta-t"><h2>${h}</h2><p>${p}</p>
        <div class="g-btns"><a class="b1" href="tel:${TEL}">전화 ${TEL}</a><a class="b2" href="${KAKAO}" target="_blank" rel="noopener noreferrer">카카오 상담</a><a class="b3" href="/factory-warehouse.html">공장·창고 매물 보기</a></div></div>
        <img src="/images/guide/office.jpg" width="640" height="640" loading="lazy" alt="운정역 앞 하이탑부동산 사무소" />
      </section>`;
const crumbLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });

const parks = Object.entries(data.parks).map(([n, P]) => ({ n, P, kinds: kindsOf(n, P), state: stateOf(P), area: areaOf(P), co: companiesOf(n), url: `/park/${P.slug}.html` }));
for (const k of parks) if (k.P.lotMap) k.lotSvg = (await read(k.P.lotMap)).trim();
const occ = (P, l) => (P.occupancy || []).find((o) => o.label === l)?.value;

// ── 진행 중인 단지(분양·조성·계획) ───────────────
const STAGE = ['용지 분양', '분양 중', '조성 중', '계획 중'];
const live = parks.filter((k) => k.P.progress).sort((a, b) => STAGE.indexOf(a.P.progress.stage) - STAGE.indexOf(b.P.progress.stage));
for (const k of live) if (!STAGE.includes(k.P.progress.stage)) throw new Error(`단계 이름 확인: ${k.n}`);
const stageTag = (s) => `<em class="st st${STAGE.indexOf(s)}">${s}</em>`;
const liveHtml = `<section class="lv"><div class="m-z"><h2>지금 진행 중인 산업단지 <span class="big">${live.length}곳</span></h2><p>분양, 공사, 계획 단계에 있는 곳입니다. 누르면 단지 자료가 열립니다.</p></div>
        <ul>${live.map((k) => `<li><a href="${k.url}${k.P.progress.link || ''}">${stageTag(k.P.progress.stage)}<b>${esc(SHORT[k.n] || k.n)}</b><span>${esc(k.P.progress.news)}</span><time>${esc(k.P.progress.date || '')}</time></a></li>`).join('')}</ul></section>`;

// ── 센트럴밸리 상업·준주거·지원시설 용지 안내 ──────────
// 구역 모양: 지구단위계획결정종합도(변경)를 따라 그렸다. 가격과 남은 필지는 공개하지 않는다(관리자 화면에서만 본다).
const LZ = [
  ['c', '상업용지', '70% 이하', '700% 이하', '10층 이하', '근린생활시설, 판매시설, 업무시설, 의료시설, 교육연구시설, 문화·집회시설, 운동시설', '정신병원과 격리병원은 안 됩니다.'],
  ['r', '준주거용지', '60% 이하', '준주거1 300%, 준주거2~4 250% 이하', '준주거1 9층, 준주거2~4 5층 이하', '단독주택, 공동주택, 근린생활시설, 업무시설, 의료시설, 교육연구시설', '아파트, 단란주점, 안마시술소, 요양병원은 안 됩니다. 준주거2~4는 판매·업무시설 면적 제한이 있습니다.'],
  ['s', '지원시설용지', '80% 이하', '400% 이하', '10층 이하', '기숙사, 근린생활시설, 판매시설, 업무시설, 의료시설, 교육연구시설', '단란주점, 안마시술소, 요양병원은 안 됩니다. 일부 필지는 근린생활시설을 1·2층에만 둘 수 있습니다.'],
  ['p', '주차장용지', '90% 이하', '구역별 400~700% 이하', '4층 이하', '노외주차장(주차전용건축물과 부속용도)', '주택과 단란주점, 안마시술소, 장의사는 안 됩니다.'],
];
// [용지, 블록 이름, 짧은 이름, 이름표 자리, { 필지 번호: 모양 }]
const LB = [
  ['r', '준주거1', '준1', [434, 118], { 1: '330,76 390,70 391,228 277,230 298,180 304,112', 2: '390,70 484,67 485,226 391,228', 3: '484,67 557,57 586,90 581,210 567,224 485,226' }],
  ['c', '상업1', '상1', [286, 330], { 1: '300,273 351,272 354,361 291,361 289,285', 2: '291,361 354,361 356,405 348,421 293,424' }],
  ['c', '상업2', '상2', [437, 330], { 1: '371,272 422,271 432,282 434,360 373,361', 2: '373,361 434,360 436,419 386,421 376,405' }],
  ['c', '상업3', '상3', [288, 510], { 1: '294,437 348,435 360,448 362,500 302,505 296,480', 2: '302,505 362,500 367,588 338,596 322,588 306,535' }],
  ['c', '상업4', '상4', [441, 500], { 1: '386,435 436,434 439,498 378,502 377,448', 2: '378,502 439,498 441,567 431,578 383,587' }],
  ['c', '상업5', '상5', [522, 344], { 1: '480,269 564,268 576,281 575,344 469,344 467,283', 2: '469,344 575,344 574,414 471,418' }],
  ['c', '상업6', '상6', [523, 494], { 1: '472,432 574,428 575,491 474,494', 2: '474,494 575,491 575,542 562,556 489,570 476,560' }],
  ['r', '준주거3', '준3', [456, 604], { 1: '326,638 364,631 371,683 320,681 302,688 312,652', 2: '364,631 406,623 412,685 371,683', 3: '406,623 450,616 456,687 412,685', 4: '450,616 493,609 500,690 456,687', 5: '493,609 536,601 543,676 518,674 517,691 500,690', 6: '536,601 566,596 580,608 590,679 543,676' }],
  ['r', '준주거2', '준2', [206, 748], { 1: '222,658 282,639 284,652 274,688 228,697', 2: '228,697 274,688 267,710 273,748 238,756', 3: '238,756 273,748 280,772 302,769 306,806 268,815 246,800' }],
  ['s', '지원1', '지1', [716, 1066], { 1: '480,1098 536,1085 558,1180 512,1190 499,1178', 2: '536,1085 588,1072 610,1168 558,1180', 3: '588,1072 641,1060 662,1156 610,1168', 4: '641,1060 694,1047 715,1144 662,1156', 5: '694,1047 730,1040 770,1075 812,1098 817,1121 715,1144', 6: '715,1144 817,1121 838,1222 738,1246', 7: '738,1246 838,1222 855,1297 764,1318 752,1310', 8: '812,1098 1005,1190 1008,1215 960,1255 900,1283 855,1297' }],
  ['s', '지원2', '지2', [617, 1272], { 1: '524,1216 604,1197 615,1272 527,1292 511,1230', 2: '604,1197 686,1180 697,1188 711,1253 615,1272', 3: '527,1292 615,1272 634,1346 552,1366 539,1357', 4: '615,1272 711,1253 725,1316 718,1328 634,1346' }],
  ['p', '주차장1', '주1', [206, 340], { '': '244,192 253,210 254,398 246,408 226,408 222,388 132,410 123,375 178,315' }],
  ['p', '주차장2', '주2', [418, 1206], { '': '341,1129 452,1103 494,1284 384,1308' }],
];
// 필지 번호 자리(겹치는 곳만 따로)
const LT = { '준주거1-2': [434, 192], '상업1-1': [328, 298], '상업1-2': [330, 394], '상업2-1': [396, 298], '상업2-2': [404, 394], '상업3-1': [334, 464], '상업3-2': [340, 556], '상업4-1': [402, 462], '상업4-2': [410, 552], '상업5-1': [522, 292], '상업5-2': [522, 400], '상업6-1': [523, 452], '상업6-2': [523, 546], '준주거2-1': [254, 672], '준주거2-2': [253, 722], '준주거2-3': [276, 788], '준주거3-1': [338, 662], '준주거3-3': [430, 662], '준주거3-4': [474, 664], '지원1-4': [676, 1110], '지원1-5': [772, 1110], '지원2-1': [556, 1244], '지원2-2': [668, 1224], '지원2-3': [572, 1328], '지원2-4': [682, 1304], '지원1-8': [908, 1212] };
const mid = (p) => { const a = p.split(' ').map((q) => q.split(',').map(Number)); let A = 0, X = 0, Y = 0; a.forEach(([x, y], i) => { const [u, v] = a[(i + 1) % a.length]; const c = x * v - u * y; A += c; X += (x + u) * c; Y += (y + v) * c; }); return [Math.round(X / (3 * A)), Math.round(Y / (3 * A))]; };
const landSvg = () => `<svg class="lmap" viewBox="64 30 966 1370" role="group" aria-label="센트럴밸리 북쪽 용지 지도. 파주역 앞에 상업1부터 상업6, 준주거1부터 준주거3 블록이 있고 공원 남쪽에 지원1과 지원2 블록이 있습니다">
          <path class="lb" d="M330,72L557,53L590,90L580,560Q584,680 610,755L644,870Q665,960 732,1036Q770,1075 812,1094L1064,1218V1488H386L340,1280L318,1131L298,1065L282,1026L260,1034L212,826L262,814L232,798L196,662L298,625L240,515L228,465L257,457L246,410L226,410L222,390L132,412L120,375L178,313L244,190L277,228L298,180L302,110Z"/>
          <path class="lw" d="M214,826L606,755L625,795L640,870L662,940Q480,955 380,995L260,1032Z"/><path class="lg" d="M284,1024L380,995Q500,955 662,940Q690,1000 728,1040L318,1131L298,1065Z"/>
          <path class="lg" d="M318,1131L341,1129L422,1488H386L340,1280ZM354,272H368L382,587L367,590ZM198,662L222,656L246,800L232,798Z"/><circle class="lg" cx="367" cy="428" r="19"/>
          <path class="li" d="M384,1318L494,1296L540,1488H422ZM565,1424L584,1400L860,1338Q960,1310 1064,1225V1488H580Z"/>
          <path class="lx" d="M320,681L371,683L500,690L517,691L518,674L590,679L606,755L316,806L308,770L297,710L302,688Z"/>
          <g class="lst" transform="translate(160 562)"><circle r="33"/><circle class="i" r="15"/><text y="-52">파주역</text></g>
          <text class="lt" x="448" y="752">존치</text><text class="lt" x="436" y="902">하천</text><text class="lt" x="478" y="1050">공원</text><text class="lt" x="850" y="1384">산업시설용지</text>
          ${LB.map(([z, name, tag, [bx, by], ps]) => `<g class="lz lz-${z}" data-z="${z}">${Object.entries(ps).map(([no, p]) => { const full = no ? `${name}-${no}` : name; const [x, y] = LT[full] || mid(p); return `<g class="lot" data-lot="${full}" tabindex="0" role="button" aria-label="${full} 보기"><polygon points="${p}"/>${no ? `<text x="${x}" y="${y + 9}">-${no}</text>` : ''}</g>`; }).join('')}<g class="lbn" transform="translate(${bx} ${by})"><rect x="-35" y="-22" width="70" height="44" rx="22"/><text y="11">${tag}</text></g></g>`).join('')}
        </svg>`;
const landSection = () => `
      <section class="land" id="land"><h2>파주역 앞 상업·준주거용지 안내</h2>
        <p class="land-p">센트럴밸리 북쪽에는 공장용지가 아닌 상업, 준주거, 지원시설, 주차장 용지가 모여 있습니다. 지도에서 필지를 누르면 블록 번호와 지을 수 있는 건물을 볼 수 있습니다.</p>
        <div class="land-g"><figure>${landSvg()}<figcaption>분양 안내도와 지구단위계획도를 바탕으로 그린 약도입니다. 실제 경계와 다를 수 있습니다.</figcaption></figure>
        <div><ul class="lk">${LZ.map(([id, n, bc, fa, fl, ok, no], i) => `<li class="lk-${id}" data-z="${id}"><button type="button" aria-expanded="${i === 0}">${n}</button><div${i ? ' hidden' : ''}><dl><div><dt>건폐율</dt><dd>${bc}</dd></div><div><dt>용적률</dt><dd>${fa}</dd></div><div><dt>층수</dt><dd>${fl}</dd></div></dl><p>${ok} 등을 지을 수 있습니다.</p><p class="no">${no}</p></div></li>`).join('')}</ul>
          <div class="land-c"><b>미분양 필지와 분양 조건은 연락 주세요</b><p id="lot-say">블록 번호를 알려주시면 문의하신 시점의 자료로 안내해 드립니다.</p><div class="g-btns"><a class="b1" href="tel:${TEL}">전화 ${TEL}</a><a class="b2" href="${KAKAO}" target="_blank" rel="noopener noreferrer">카카오 상담</a></div></div>
        </div></div>
        <p class="p-note">건축 기준은 지구단위계획결정종합도(변경) 기준이며, 필지별 허용 용도는 계약 전에 파주시에서 다시 확인해야 합니다.</p>
      </section>`;
const landScript = `
    <script>
      (function(){
        var A=function(s){return [].slice.call(document.querySelectorAll(s))},L=A('.lk li'),G=A('.lz'),T=A('.lot'),say=document.getElementById('lot-say'),base=say.textContent;
        function pick(z,lot){L.forEach(function(l){var o=l.dataset.z===z;l.lastElementChild.hidden=!o;l.firstElementChild.setAttribute('aria-expanded',o)});G.forEach(function(g){g.classList.toggle('on',g.dataset.z===z)});T.forEach(function(t){t.classList.toggle('sel',t.dataset.lot===lot)});
          say.textContent=lot?'고르신 필지는 '+lot+'입니다. 전화하실 때 이 번호를 말씀해 주세요.':base}
        L.forEach(function(l){l.firstElementChild.addEventListener('click',function(){pick(l.dataset.z)})});
        T.forEach(function(t){var go=function(){pick(t.parentNode.dataset.z,t.dataset.lot)};t.addEventListener('click',go);t.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})});
        pick('c');
      })();
    </script>`;

// ── 필지를 눌러 보는 지도(업종 안내) ── P.lotMap에 SVG 경로가 있는 단지만. 평수 추정값(data-py)은 손님 화면에서 뺀다.
const LOT_IND = { C10: '식품', C11: '음료', C13: '섬유', C14: '의복', C16: '목재', C17: '종이', C18: '인쇄', C20: '화학', C21: '의약품', C22: '플라스틱·고무', C23: '유리·비금속', C24: '1차 금속', C25: '금속가공', C26: '전자부품', C27: '의료·정밀기기', C28: '전기장비', C29: '기계', C30: '자동차', C31: '운송장비', C32: '가구', C33: '기타 제품', C34: '기계 수리', E38: '폐기물·재활용', H52: '창고·물류', J58: '출판', J59: '영상·오디오', J60: '방송', J582: '소프트웨어', J63: '정보서비스', R90: '공연·전시' };
const lotSection = (P, svg, name) => {
  const rule = Object.fromEntries((P.rules.find((r) => r.title === '건축 기준')?.rows || []).map((r) => [r.label, r.text]));
  const ind = rule['산업시설·물류시설'] || rule['산업시설'];
  const ok = rule['지원시설 허용용도'] || P.rules.find((r) => r.title === '지원시설')?.rows.find((r) => r.label === '지을 수 있는 건물')?.text;
  const info = { ind: LOT_IND, 산업시설: ind, 물류시설: ind, 지원시설: rule['지원시설'], 주차장: rule['주차장'], ok, name, ask: P.lotAsk ? '' : P.status === '준공' ? '지금 거래할 수 있는 자리가 있는지 확인해 드립니다.' : '분양 일정이 나올 때 알려 드립니다.' }; // 살 수 있는 필지가 없는 단지(lotAsk)는 업종별 문의 문구를 쓰지 않는다
  const col = Object.fromEntries([...svg.matchAll(/style="--c:(#\w+)"[^>]*data-ind="([^"]+)"/g)].map((m) => [m[2], m[1]])); // 업종별로 칠한 지도만
  const one = Object.keys(LOT_IND).every((c) => !svg.includes(c) || col[c]); // 업종마다 자기 색이 있으면 버튼에도 색을 붙인다
  const mix = svg.includes('#86de5c'); // 법원1: 네 업종 함께 가능한 블록을 한 색으로 칠한 지도
  const key = one && mix ? [] : Object.entries(col).filter(([k]) => !one || k.includes(' ')).sort((a, b) => a[0].split(' ').length - b[0].split(' ').length);
  const num = {}; for (const m of svg.matchAll(/style="--c:#\w+"[^>]*data-ind="([^"]+)"/g)) num[m[1]] = (num[m[1]] || 0) + 1;
  const fold = key.length > 10; if (fold) key.sort((a, b) => num[b[0]] - num[a[0]]); // 색이 많은 단지는 필지가 많은 8가지만 먼저 보이고 나머지는 접는다
  const keyUl = (l) => `<ul class="lots-c">${l.map(([k, c]) => `<li><i style="background:${c}"></i><span>${k.split(' ').map((x) => LOT_IND[x]).join(', ')}</span></li>`).join('')}</ul>`;
  const has = new Set([...svg.matchAll(/data-ind="([^"]*)"/g)].flatMap((m) => m[1].split(' ')));
  return `
      <section class="land lots" id="lots"><h2>필지별로 들어올 수 있는 업종</h2>
        <p class="land-p">하시는 업종을 고르면 들어갈 수 있는 필지가 진하게 표시됩니다. 지도에서 필지를 바로 눌러도 됩니다.</p>
        <div class="lc" role="group" aria-label="업종으로 필지 찾기">${Object.entries(LOT_IND).filter(([c]) => has.has(c)).map(([c, t]) => `<button type="button" data-c="${c}" aria-pressed="false">${one ? `<i style="background:${col[c]}"></i>` : ''}${t}</button>`).join('')}</div>
        <div class="land-g"><figure><div class="lots-m">${svg.replace(/ data-py="[^"]*"/g, '')}</div><p class="lots-h">지도를 옆으로 밀면 나머지 필지가 보입니다.</p><figcaption>${esc(P.lotMapNote)}</figcaption></figure>
        <div><p class="lots-k">${one && mix ? '<span class="k-m">식품·금속가공·기계·가구 함께 가능</span>' : ''}${/u-s"/.test(svg) ? '<span class="k-w">지원시설</span>' : ''}${/u-p"/.test(svg) ? '<span class="k-p">주차장</span>' : ''}</p><div class="lots-i" id="lot-info" aria-live="polite"><h3>필지를 눌러 보세요</h3><p>필지 번호와 들어올 수 있는 업종, 건축 기준이 나옵니다.</p></div>
          <div class="land-c" id="lot-ask"><b>${P.lotAsk ? esc(P.lotAsk[0]) : P.status === '준공' ? '매물과 가격은 연락 주세요' : '분양 소식은 연락 주세요'}</b><p id="lot-say">${P.lotAsk ? esc(P.lotAsk[1]) : `필지 번호나 업종을 알려주시면 ${P.status === '준공' ? '지금 거래할 수 있는 자리를 확인해' : '분양 일정이 나올 때 알려'} 드립니다.`}</p><div class="g-btns"><a class="b1" href="tel:${TEL}">전화 ${TEL}</a><a class="b2" href="${KAKAO}" target="_blank" rel="noopener noreferrer">카카오 상담</a></div><p class="ask-m" id="ask-m" hidden></p></div>${key.length ? `
          <div id="lot-key"><h4 class="lots-ch">지도 색 안내</h4>${keyUl(fold ? key.slice(0, 8) : key)}${fold ? `<details class="lots-more"><summary>나머지 색 ${key.length - 8}가지 보기</summary>${keyUl(key.slice(8))}</details>` : ''}</div>` : ''}
        </div></div>
        <p class="p-note">업종은 ${P.status === '준공' ? '관리기본계획' : '산업단지계획'} 기준이며, 세부 업종과 배출 조건에 따라 입주가 제한될 수 있습니다. 계약 전에 파주시에서 다시 확인해야 합니다.</p>
      </section>
      <script type="application/json" id="lot-data">${JSON.stringify(info)}</script>`;
};
const lotScript = `
    <script>
      (function(){
        var D=JSON.parse(document.getElementById('lot-data').textContent),A=function(s){return [].slice.call(document.querySelectorAll(s))},T=A('.lots .lot'),B=A('.lc button'),I=document.getElementById('lot-info'),say=document.getElementById('lot-say'),base=say.textContent,code='',C=document.getElementById('lot-ask'),ct=C.firstElementChild,ctb=ct.textContent,M=document.getElementById('ask-m'),msg='';
        // 고른 업종·필지에 맞춰 상담 칸을 바꾸고, 카카오를 누르면 문의 글을 복사해 둔다
        function ask(t,p,m){ct.textContent=t||ctb;say.textContent=p||base;msg=m||'';M.hidden=!msg;M.textContent='';if(msg)M.append(el('span','카카오를 누르면 이 문의 글이 복사됩니다'),el('q',msg));C.classList.toggle('on',!!msg)}
        C.querySelector('.b2').addEventListener('click',function(){if(msg&&navigator.clipboard)navigator.clipboard.writeText(msg).then(function(){M.firstElementChild.textContent='문의 글을 복사했습니다. 채팅창에 붙여넣어 주세요'}).catch(function(){})});
        function el(t,x){var e=document.createElement(t);e.textContent=x;return e}
        function has(t){return code&&t.dataset.ind.split(' ').indexOf(code)>-1}
        function paint(sel){var k=document.getElementById('lot-key');if(k)k.hidden=!!code;T.forEach(function(t){t.classList.toggle('hit',!!has(t));t.classList.toggle('dim',!!code&&!has(t));t.classList.toggle('sel',t===sel)});B.forEach(function(b){b.setAttribute('aria-pressed',b.dataset.c===code)})}
        // 휴대폰에서는 지도가 화면보다 넓어, 고른 업종의 필지가 가장 많이 보이는 쪽으로 옮긴다
        function slide(){var W=document.querySelector('.lots-m'),w=W.clientWidth;if(W.scrollWidth<=w+4)return;var x0=W.getBoundingClientRect().left-W.scrollLeft,R=T.filter(has).map(function(t){var r=t.getBoundingClientRect();return[r.left-x0,r.right-x0]}),best=null;
          R.forEach(function(a){var s=a[0]-12,In=R.filter(function(b){return b[0]>=s&&b[1]<=s+w});if(!best||In.length>best.length)best=In});
          if(best&&best.length){var l=Math.min.apply(0,best.map(function(b){return b[0]})),h=Math.max.apply(0,best.map(function(b){return b[1]}));W.scrollTo({left:(l+h-w)/2,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}}
        // 지도가 길어 설명이 화면 밖에 있으면 아래에 짧게 띄운다
        var K=null;function hide(){if(K){K.remove();K=null}}
        function pop(h,x,to){hide();var r=I.getBoundingClientRect();if(r.top>=0&&r.top<innerHeight-120)return;K=el('button','');K.type='button';K.className='lots-t';K.append(el('b',h),el('span',x));K.addEventListener('click',function(){hide();to.scrollIntoView({block:'center'})});document.body.append(K)}
        function tip(n,ind,m){pop(n,[m&&m.split(',').length===1?'약 '+Math.round(m*.3025).toLocaleString()+'평':'',ind.map(function(c){return D.ind[c]}).join(', ')].filter(Boolean).join(' · ')||'자세히 보기',I)}
        addEventListener('scroll',function(){if(K){var r=I.getBoundingClientRect();if(r.top>=0&&r.top<innerHeight-120)hide()}},{passive:true});
        function show(t){if(code&&!has(t))code='';var u=t.dataset.use,n=t.dataset.lot,ind=t.dataset.ind?t.dataset.ind.split(' '):[];I.innerHTML='';I.append(el('h3',n),el('p',u+'용지'.replace(u==='주차장'?'용지':'','')));
          if(ind.length){I.append(el('h4','들어올 수 있는 업종'));var ul=el('ul','');ind.forEach(function(c){ul.append(el('li',D.ind[c]))});I.append(ul)}
          if(t.dataset.m2){var m=t.dataset.m2.split(',');I.append(el('h4',m.length>1?'획지 '+m.length+'개':'면적'));var o=el('ol','');o.className='lots-a';m.forEach(function(v,i){o.append(el('li',(m.length>1?n.replace(/^산업/,'')+'-'+(i+1)+'  ':'')+'약 '+Math.round(v*.3025).toLocaleString()+'평 ('+(+v).toLocaleString()+'㎡)'))});I.append(o)}
          if(u==='지원시설'&&D.ok){I.append(el('h4','지을 수 있는 건물'),el('p',D.ok))}
          if(D[u]){I.append(el('h4','건축 기준'),el('p',D[u]))}
          ask(n+' 필지가 궁금하세요?',D.ask?'전화하실 때 이 번호를 말씀해 주세요. '+D.ask:'고르신 필지는 '+n+'입니다. 전화하실 때 이 번호를 말씀해 주세요.',D.name+' '+n+' 필지 문의드립니다.');paint(t);tip(n,ind,t.dataset.m2);if(t!==t.parentNode.lastElementChild&&document.activeElement!==t)t.parentNode.appendChild(t)}
        B.forEach(function(b){b.addEventListener('click',function(){code=code===b.dataset.c?'':b.dataset.c;I.innerHTML='';hide();ask();
          if(code){var L=T.filter(has).map(function(t){return t.dataset.lot});I.append(el('h3',D.ind[code]+' '+L.length+(T[0].dataset.lot.indexOf(' ')<0&&T[0].dataset.m2?'개 블록':'개 필지')),el('p',L.join(', ')));var w=L.length+(T[0].dataset.lot.indexOf(' ')<0&&T[0].dataset.m2?'개 블록':'개 필지'),d=D.ind[code];if(D.ask){ask(d+' 자리 찾으세요?',d+' 업종이 들어갈 수 있는 곳은 '+w+'입니다. '+D.ask,D.name+'에서 '+d+' 업종이 들어갈 자리를 찾습니다.');pop(d+' 가능 '+w,'눌러서 필지 보고 문의하기',C)}}else{I.append(el('h3','필지를 눌러 보세요'),el('p','필지 번호와 들어올 수 있는 업종, 건축 기준이 나옵니다.'))}paint();if(code)slide()})});
        T.forEach(function(t){t.addEventListener('click',function(){show(t)});t.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();show(t)}})});
      })();
    </script>`;

// ── 단지별 페이지 ───────────────────────────────
const dl = (rows) => `<dl class="p-dl">${rows.filter((r) => r && r[1]).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
const wait = (t) => `<p class="p-wait">${t}</p>`;
const page = (k) => {
  const { n, P, kinds, state, co } = k;
  const full = FULL(n); const planned = state === '계획 중';
  const groups = groupsOf(co);
  const kindText = n === '오산' ? '인쇄 관련업 전용' : kinds.length ? `${kinds.slice(0, 5).join(', ')}${kinds.length > 5 ? ' 등' : ''}` : '';
  const desc = `${full} ${pyText(P.areaM2)}, ${P.location.replace(/^파주시 /, '')}. ${kindText ? `가능 업종(${kindText}), ` : ''}${co.length ? `등록공장 ${co.length}곳, ` : ''}교통과 입주 전 확인할 점을 정리했습니다.`;
  const facts = [['규모', pyText(P.areaM2), `${num(Math.round(P.areaM2))}㎡`], ['상태', state, P.period.replace(/\(.*?\)/g, '').trim()],
    occ(P, '입주업체') || occ(P, '입주공장') ? ['입주', occ(P, '입주업체') || occ(P, '입주공장'), '파주시 안내'] : null,
    occ(P, '분양률') ? ['분양률', occ(P, '분양률'), '파주시 안내'] : null].filter(Boolean);
  const land = Object.entries(P.landUse || {}).filter(([, v]) => v); const tot = land.reduce((a, [, v]) => a + v, 0);
  const near = POS[n] ? parks.filter((x) => POS[x.n] && x.n !== n).map((x) => [Math.hypot(POS[x.n][0] - POS[n][0], POS[x.n][1] - POS[n][1]), x]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((x) => x[1]) : parks.filter((x) => x.state !== '준공' && x.n !== n);
  const row = (c) => `<tr><th scope="row">${esc(c.name)}</th><td>${esc(c.industry)}</td><td>${esc(c.address.replace(/^경기도 파주시 /, ''))}</td></tr>`;
  const occNum = parseInt((occ(P, '입주업체') || occ(P, '입주공장') || '').replace(/\D/g, ''), 10);
  const body = `    <div class="g-hero"><div class="g-in">
      <nav class="g-crumb" aria-label="현재 위치"><a href="/">홈</a> › <a href="/maps.html">파주 지도</a> › <a href="/industrial-parks.html">산업단지</a></nav>
      <div class="g-top p-top">
        <div>
          <h1>${full}</h1>
          <p class="g-lead">${esc(P.location)}${kindText ? `<br><strong>${kindText}</strong>` : ''}</p>
          <div class="p-facts">${facts.map(([a, b, c]) => `<div><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('')}</div>
          <div class="g-btns"><a class="b1" href="tel:${TEL}">전화 ${TEL}</a><a class="b2" href="${KAKAO}" target="_blank" rel="noopener noreferrer">카카오 상담</a>${P.landSale ? '<a class="b4" href="#land">상업·준주거용지 보기</a>' : ''}</div>
        </div>
        ${POS[n] ? `<figure class="g-map">${mapSvg(parks, { on: n, cls: 'one' })}<figcaption>파주시 산업단지 위치도를 바탕으로 그린 약도입니다.</figcaption></figure>` : `<div class="p-nomap"><b>${planned ? '아직 계획 단계입니다' : '위치 확인 중'}</b><p>세부 구역이 고시되면 지도에 표시하겠습니다.</p></div>`}
      </div>
    </div></div>
    <main class="g-main">
      <section class="p-say"><h2>하이탑이 보는 ${esc(SHORT[n] || n)}</h2><p>${esc(P.hitopComment)}</p></section>
${P.landSale ? landSection() : ''}
${P.lotMap ? lotSection(P, k.lotSvg, full) : ''}
${P.progress && !P.landSale ? `
      <section class="split"><h2>지금 단계</h2><div>${dl([['단계', P.progress.stage], ['최근 소식', `${P.progress.news}${P.progress.date ? ` (${P.progress.date})` : ''}`], ['다음 일정', P.progress.next]])}</div></section>` : ''}

      <section class="split"><h2>들어올 수 있는 업종</h2><div>
        ${P.industries.length ? `<ul class="p-ind">${P.industries.map((i) => { const [a, b] = i.name.split(' · 배치 ').length > 1 ? i.name.split(' · 배치 ') : i.name.split(/ · (?=[\d통산])/); return `<li>${esc(a)}${b ? ` <b>${esc(b)}</b>` : ''}${i.code ? `<small>${esc(i.code)}</small>` : ''}</li>`; }).join('')}</ul>` : wait(planned ? '산업단지계획이 승인된 뒤에 정해집니다.' : '공개된 자료에서 유치업종을 찾지 못했습니다. 관리기본계획으로 확인해 드립니다.')}
        ${P.industriesNote && P.industries.length ? `<p class="p-note">${esc(P.industriesNote)}</p>` : ''}
        ${P.industries.length ? '<p class="p-note">유치업종에 들어 있어도 폐수·소음 같은 조건 때문에 입주가 제한될 수 있습니다.</p>' : ''}${P.industryPlanImage ? `
        <a class="p-img" href="/${P.industryPlanImage}" target="_blank" rel="noopener"><img src="/${P.industryPlanImage}" loading="lazy" alt="${full} 업종별 배치계획도" /><span>업종별 배치계획도 크게 보기</span></a>` : ''}
      </div></section>
${(P.rules || []).map((r) => `
      <section class="split"><h2>${esc(r.title)}</h2><div>${dl(r.rows.map((t) => [t.label, t.text]))}${r.note ? `<p class="p-note">${esc(r.note)}</p>` : ''}</div></section>`).join('')}${co.length >= 10 ? `
      <section class="split"><h2>실제로 많은 업종</h2><div>
        <ul class="p-bars">${groups.slice(0, 6).map(([g, c]) => `<li><span>${g}</span><i><em style="width:${Math.round(c / groups[0][1] * 100)}%"></em></i><b>${c}곳</b></li>`).join('')}</ul>
        <p class="p-note">등록공장 ${co.length}곳을 업종명 기준으로 하이탑부동산이 묶었습니다.</p>
      </div></section>` : ''}
${!planned ? `
      <section class="split"><h2>교통·기반시설</h2><div>
        ${P.traffic ? dl(P.traffic.map((t) => [t.label, t.text])) : wait('공개된 거리 자료가 없습니다. 위치도와 현장으로 확인해 드립니다.')}
        ${P.infra ? dl(P.infra.map((t) => [t.label, t.text])) : ''}
      </div></section>` : ''}
${land.length ? `
      <section class="split"><h2>용지 구성</h2><div>
        <ul class="p-bars">${land.sort((a, b) => b[1] - a[1]).map(([a, v]) => `<li><span>${a}</span><i><em style="width:${(v / tot * 100).toFixed(1)}%"></em></i><b>${(v / tot * 100).toFixed(1)}%</b></li>`).join('')}</ul>
        ${P.landUseNote ? `<p class="p-note">${esc(P.landUseNote)}</p>` : ''}${P.landUseLink ? `
        <p class="p-note"><a href="${esc(P.landUseLink.url)}" target="_blank" rel="noopener noreferrer">${esc(P.landUseLink.label)} →</a></p>` : ''}
        ${P.landUseImage ? `<a class="p-img" href="/${P.landUseImage}" target="_blank" rel="noopener"><img src="/${P.landUseImage}" loading="lazy" alt="${full} 토지이용계획도" /><span>토지이용계획도 크게 보기</span></a>` : ''}
      </div></section>` : ''}
${co.length ? `
      <section class="split"><h2>등록공장 ${co.length}곳</h2><div>
        ${occNum && Math.abs(occNum - co.length) > 5 ? `<p class="p-warn">파주시 안내의 입주 수(${occNum}곳)와 다릅니다. 이 명단은 공장등록 자료에 단지 이름이 적힌 곳만 모은 것이라 빠진 업체가 있습니다.</p>` : ''}
        <div class="p-co"><table><thead><tr><th scope="col">회사명</th><th scope="col">업종</th><th scope="col">주소</th></tr></thead><tbody>${co.slice(0, 8).map(row).join('')}</tbody></table></div>
        ${co.length > 8 ? `<details class="p-more"><summary>나머지 ${co.length - 8}곳 모두 보기</summary><div class="p-co"><table><thead class="sr"><tr><th scope="col">회사명</th><th scope="col">업종</th><th scope="col">주소</th></tr></thead><tbody>${co.slice(8).map(row).join('')}</tbody></table></div></details>` : ''}
        <p class="p-note">${esc(comp.date.replace(/-/g, '.'))} 기준 파주시 등록공장 자료이며, 실제 가동 여부는 다를 수 있습니다.</p>
      </div></section>` : ''}

      <section class="split"><h2>진행 경과</h2><div>
        <ol class="p-time">${(P.history || []).map((h) => `<li><time>${esc(h.date)}</time><span>${esc(h.text)}${h.notice ? ` <small>${h.url ? `<a href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">${esc(h.notice)}</a>` : esc(h.notice)}</small>` : ''}</span></li>`).join('')}</ol>
        ${P.occupancyNote ? `<p class="p-note">${esc(P.occupancyNote)}</p>` : ''}
        ${dl([['사업시행자', P.developer], ...(P.contacts || []).map((c) => [c.label, c.tel])])}
      </div></section>

      <p class="p-guide"><a href="/guide/paju-industrial-park-by-industry.html">계약 전에 확인할 5가지와 업종별 추천 단지 보기 →</a></p>

      <section><h2>${POS[n] ? '가까운 산업단지' : '다른 추진 단지'}</h2><ul class="p-near">${near.map((x) => `<li><a href="${x.url}"><b>${esc(SHORT[x.n] || x.n)}</b><span>${pyText(x.P.areaM2)}, ${x.state}</span></a></li>`).join('')}</ul></section>

      ${cta(planned || state === '조성 중' ? '분양 소식이 나오면 알려드릴까요?' : '이 단지에 맞는 공장을 찾으시나요?', planned || state === '조성 중' ? '업종과 필요한 평수를 남겨주시면 일정이 나올 때 연락드립니다.' : '업종과 필요한 평수를 알려주시면 입주 가능 여부부터 확인해 드립니다.')}

      <aside class="g-src"><h2>자료 출처</h2><ul>${(P.sources || []).map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a></li>`).join('')}${co.length ? '<li><a href="https://www.data.go.kr/data/15127647/fileData.do" target="_blank" rel="noopener noreferrer">공공데이터포털 파주시 등록공장 자료</a></li>' : ''}</ul><p>일반 정보이며, 입주 가능 여부는 필지별 관리기본계획과 관리기관 확인으로 최종 결정됩니다.</p></aside>
    </main>`;
  return shell({ title: `${full} 업종·위치·입주기업`, desc, url: SITE + k.url, image: OG, body, script: P.landSale ? landScript : P.lotMap ? lotScript : '',
    ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'Place', name: P.officialName, address: `경기도 ${P.location}`, description: P.hitopComment, url: SITE + k.url }, crumbLd([['홈', `${SITE}/`], ['산업단지', `${SITE}/industrial-parks.html`], [full, SITE + k.url]])] } });
};

// ── 김포 산업단지: 손님 화면에는 기본 공개자료(이름, 읍면, 면적, 업종, 상태)만 쓴다. 필지 도면·공장 명단·연락처·사업비는 관리자 화면 전용 ──
const GP = JSON.parse(await read('data/parks-gimpo.json'));
const G_CHECK = ['학운7', '한강시네폴리스']; // 김포시에 진행 상태를 확인하기 전까지 '확인 중'
const G_ALL = KIND.map(([k]) => k).filter((k) => k !== '영상·방송');
const gimpo = Object.entries(GP.parks).map(([n, P]) => {
  const any = (P.industries || []).some((i) => /모든 제조업/.test(i.name));
  return { n, P, any, kinds: any ? G_ALL : kindsOf(n, P), state: G_CHECK.includes(n) ? '확인 중' : stateOf(P), area: (P.location.match(/김포시\s+([가-힣]+[읍면동])/) || [])[1] || '' };
});
// 단지 대표 지번의 좌표(카카오 주소 검색, 2026.12.30). [위도, 경도, 이름표 위치]
const G_POS = {
  상마: [37.6883, 126.5466, 26, 12], 통진: [37.6981, 126.5703, 26, -8], 율생: [37.6465, 126.577, 26, 12], 항공: [37.6175, 126.5765, -24, 12, 'end'], 한강시네폴리스: [37.633, 126.7314, 0, -28, 'middle'],
  양촌: [37.6205, 126.6215, 26, 12], 대포: [37.612, 126.6287, 26, 12], 학운: [37.6031, 126.5824, 0, 50, 'middle'], 학운2: [37.6037, 126.5905, 0, -28, 'middle'], 학운3: [37.61, 126.6015, 0, -28, 'middle'], 학운4: [37.61, 126.6168, 26, 12],
  학운5: [37.6115, 126.592, 0, -28, 'middle'], 학운6: [37.602, 126.6005, 26, 12], 학운7: [37.5983, 126.5929, 26, 12], '학운3-1': [37.6075, 126.6097, 0, 50, 'middle'], '학운4-1': [37.6103, 126.612, 0, -28, 'middle'],
};
if (gimpo.some((p) => !G_POS[p.n])) throw new Error('김포 단지 좌표가 없습니다');
const G_LAND = '280,147 342,154 471,70 574,71 632,278 599,475 617,523 815,638 853,685 1042,812 1024,843 1037,884 1012,911 925,883 873,919 847,865 784,868 745,817 714,823 717,783 606,691 544,672 516,714 488,721 449,823 411,807 335,863 336,837 301,832 289,812 271,838 249,817 229,829 212,799 197,715 133,602 176,568 161,541 118,520 142,473 140,437 129,386 101,342 132,206 89,147 110,123 85,112 104,32 211,84 280,147'; // 통계청 행정구역 경계(2018)를 줄인 것
const G_ROAD = smooth('994,880 940,837 844,802 807,783 769,753 691,697 668,672 589,591 565,568 517,544 452,501 398,475 332,445 303,427 270,413 242,378 206,368 174,350 139,295'); // 김포대로(48번 국도)
const G_IN = (n) => /^학운|^양촌|^대포/.test(n);
const gimpoSvg = () => {
  const xy = ([la, lo], z) => { const x = (lo - 126.52) * 88.2, y = (37.8 - la) * 111; return z ? [Math.round(130 + (x - 5.5) * 190), Math.round(1072 + (y - 19.92) * 190)] : [Math.round(95 + x * 38), Math.round(y * 38 - 10)]; };
  const pins = gimpo.map((p) => { const q = G_POS[p.n], [x, y] = xy(q, G_IN(p.n)); return `<a href="#${p.P.slug}" aria-label="김포 ${p.n} 산업단지" class="pin${p.state === '조성 중' ? ' live' : ''}" data-n="김포 ${p.n}" transform="translate(${x} ${y})"><circle class="hit" r="30"/><circle class="dot" r="14"/><text x="${q[2]}" y="${q[3]}" text-anchor="${q[4] || 'start'}">${p.n}</text></a>`; }).join('');
  return `<svg class="gmap hub" viewBox="0 20 1140 1590" role="group" aria-label="김포 산업단지 위치 약도. 아래쪽은 학운·양촌 일대 확대"><path class="land" d="M${G_LAND.replace(/ /g, 'L')}Z"/><g class="road"><path d="${G_ROAD}"/></g><g class="rn"><text x="545" y="612" text-anchor="end">김포대로</text></g><g class="g-zoom"><path class="ln" d="M294,850L20,984M472,850L1120,984"/><rect class="sm" x="294" y="736" width="178" height="114" rx="14"/><text x="486" y="838">학운·양촌 일대</text><rect class="bg" x="20" y="984" width="1100" height="612" rx="26"/><text x="50" y="1034">학운·양촌 일대 확대</text></g>${pins}</svg>`;
};

// ── 종합정보 첫 화면 ─────────────────────────────
const cnt = (s) => parks.filter((p) => p.state === s).length;
const totalM2 = parks.reduce((a, p) => a + p.P.areaM2, 0);
const ALL = parks.length + gimpo.length;
const listRow = (p) => `<li data-c="파주" data-n="${p.n}" data-k="${p.kinds.join('|')}" data-a="${p.area}" data-s="${p.state}"><a href="${p.url}"><b>${esc(SHORT[p.n] || p.n)}</b><span class="l-w">${esc(p.area || '구역 미정')}</span><span class="l-a">${pyText(p.P.areaM2)}</span><span class="l-k">${p.n === '오산' ? '인쇄 관련업 전용' : p.kinds.length ? p.kinds.map((x) => `<span class="nw">${x}</span>`).join(', ') : p.state === '계획 중' ? '승인 후 결정' : '업종 확인 중'}</span><span class="l-s s${['준공', '조성 중', '계획 중'].indexOf(p.state)}">${p.state}</span></a></li>`;
const gimpoRow = (p) => `<li id="${p.P.slug}" data-c="김포" data-n="김포 ${p.n}" data-k="${p.kinds.join('|')}" data-a="${p.area}" data-s="${p.state}"><div class="l-r"><b>${p.n}</b><span class="l-w">${p.area}</span><span class="l-a">${pyText(p.P.areaM2)}</span><span class="l-k">${p.any ? '제한업종을 뺀 모든 제조업, 창고·물류' : p.n === '항공' ? '항공 등 운송장비 제조, 항공 운송' : p.kinds.length ? p.kinds.map((x) => `<span class="nw">${x}</span>`).join(', ') : '업종 확인 중'}</span><span class="l-s s${p.state === '준공' ? 0 : p.state === '조성 중' ? 1 : 2}">${p.state}</span></div></li>`;
const hub = shell({
  title: `파주·김포 산업단지 ${ALL}곳 지도·업종`, desc: `파주 산업단지 ${parks.length}곳과 김포 산업단지 ${gimpo.length}곳을 지도에서 찾고 업종, 지역, 상태로 걸러 보세요. 단지별 위치, 면적, 가능 업종을 정리했습니다.`,
  url: `${SITE}/industrial-parks.html`, image: OG,
  ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: '파주·김포 산업단지 종합정보', url: `${SITE}/industrial-parks.html` }, { '@type': 'ItemList', itemListElement: parks.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: FULL(p.n), url: SITE + p.url })).concat(gimpo.map((p, i) => ({ '@type': 'ListItem', position: parks.length + i + 1, name: p.P.officialName, url: `${SITE}/industrial-parks.html#${p.P.slug}` }))) }, crumbLd([['홈', `${SITE}/`], ['부동산정보', `${SITE}/info.html`], ['산업단지', `${SITE}/industrial-parks.html`]])] },
  body: `    <div class="g-hero"><div class="g-in">
      <nav class="g-crumb" aria-label="현재 위치"><a href="/">홈</a> › <a href="/maps.html">파주 지도</a> › 산업단지</nav>
      <div class="g-top">
        <div>
          <h1>파주·김포<br>산업단지 ${ALL}곳,<br>지도에서 찾으세요</h1>
          <div class="h-city" role="group" aria-label="도시 선택"><button type="button" data-city="파주" aria-pressed="true">파주 <b>${parks.length}곳</b></button><button type="button" data-city="김포" aria-pressed="false">김포 <b>${gimpo.length}곳</b></button></div>
          <p class="g-lead" data-c="김포" hidden>만드시는 것을 고르면 들어갈 수 있는 단지가 지도에 켜집니다. 단지를 누르면 위치, 면적, 가능 업종이 있는 줄로 갑니다.</p>
          <p class="g-lead" data-c="파주">만드시는 것을 고르면 들어갈 수 있는 단지가 지도에 켜집니다. 단지를 누르면 자세한 자료가 열립니다.</p>
          <div class="tabs h-tabs" role="group" aria-label="업종 선택"><button type="button" class="tab" data-k="" aria-pressed="true">전체</button>${KIND.map(([k]) => `<button type="button" class="tab" data-k="${k}" aria-pressed="false">${k}</button>`).join('')}</div>
          <p class="h-res" id="res" aria-live="polite">전체 <b>${parks.length}곳</b></p>
          <p class="h-go"><a href="/factory-warehouse.html">공장·창고 매물 보기</a><a data-c="파주" href="/factory-map.html">산업단지 밖 공장 지도</a></p>
        </div>
        <figure class="g-map" data-c="파주">${mapSvg(parks, { link: true, cls: 'hub' })}<figcaption>파주시 산업단지 위치도를 바탕으로 그린 약도입니다. 계획 중인 ${cnt('계획 중')}곳은 구역이 확정되면 표시합니다.</figcaption></figure>
        <figure class="g-map" data-c="김포" hidden>${gimpoSvg()}<figcaption>단지 대표 지번으로 위치를 표시한 약도입니다. 주황 점은 조성 중인 단지입니다.</figcaption></figure>
      </div>
    </div></div>
    <main class="g-main">
      <section class="h-list">
        <div class="h-head"><h2>단지 목록</h2>
          <div class="h-f"><label><span>지역</span><select id="fa"><option value="">전체 지역</option></select></label><label><span>상태</span><select id="fs"><option value="">전체 상태</option></select></label></div>
        </div>
        <ul id="list">${parks.map(listRow).join('')}${gimpo.map(gimpoRow).join('')}</ul>
        <p class="l-note" data-c="김포" hidden>가능 업종은 관리기본계획의 유치업종을 묶어 적은 것입니다. 세부 업종, 필지, 현재 매물은 <a href="tel:031-949-8969">031-949-8969</a>로 물어보시면 확인해 드립니다.</p>
        <p class="p-wait" id="none" hidden>조건에 맞는 단지가 없습니다. 지역이나 상태를 바꿔 보세요.</p>
      </section>

      <section class="h-guide" data-c="파주"><div><h2>공장은 산업단지 밖에 더 많습니다</h2><p>파주 등록공장의 약 90%는 산업단지 밖에 있습니다. 지역별, 업종별로 모인 곳을 확인하세요.</p></div><a href="/factory-map.html">공장 분포 지도 보기</a></section>

      <section class="h-guide" data-c="파주"><div><h2>어느 단지가 맞는지 모르시겠다면</h2><p>업종별로 먼저 볼 단지와 입주계약 전에 확인할 5가지를 정리했습니다.</p></div><a href="/guide/paju-industrial-park-by-industry.html">업종별 추천 보기</a></section>

      ${cta('찾는 조건을 알려주세요', '업종과 필요한 평수를 알려주시면 들어갈 수 있는 단지와 매물을 함께 확인해 드립니다.')}

      <aside class="g-src"><h2>자료 출처</h2><ul>
        <li><a href="https://www.paju.go.kr/www/www_02/city/city_indus/city_indus_00/city_indus_00_03.jsp" target="_blank" rel="noopener noreferrer">파주시 산업단지 현황</a></li>
        <li><a href="https://www.gimpo.go.kr/portal/contents.do?key=12207" target="_blank" rel="noopener noreferrer">김포시 산업단지 현황</a> (${GP.updated.replace(/-/g, '.')} 확인)</li>
        <li><a href="https://www.gg.go.kr/return/contents/contents.do?ciIdx=1371&amp;menuId=3755" target="_blank" rel="noopener noreferrer">경기도 산업단지 현황</a></li>
        <li><a href="https://www.data.go.kr/data/15127647/fileData.do" target="_blank" rel="noopener noreferrer">공공데이터포털 파주시 등록공장 자료</a> (${esc(comp.date.replace(/-/g, '.'))} 기준)</li>
        <li><a href="https://www.factoryon.go.kr/" target="_blank" rel="noopener noreferrer">팩토리온</a>, <a href="https://www.eum.go.kr/" target="_blank" rel="noopener noreferrer">토지이음</a></li></ul>
        <p>하이탑부동산 정리, ${data.updated.replace(/-/g, '.')} 기준. 입주 가능 여부는 관리기관 확인으로 최종 결정됩니다.</p></aside>
    </main>`,
  script: `
    <script>
      (function(){
        var $=function(s){return document.querySelector(s)},all=function(s){return [].slice.call(document.querySelectorAll(s))};
        var tabs=all('.h-tabs .tab'),items=all('#list li'),pins=all('.gmap .pin'),fa=$('#fa'),fs=$('#fs'),cb=all('.h-city button'),kind='',city='파주';
        function uniq(k){var c={};items.forEach(function(li){if(li.dataset.c===city&&li.dataset[k])c[li.dataset[k]]=(c[li.dataset[k]]||0)+1});return c}
        function fill(sel,first,c,keys,num){sel.replaceChildren(new Option(first,''));keys.forEach(function(k){sel.add(new Option(num?k+' '+c[k]:k,k))})}
        function setCity(c){
          city=c;
          all('[data-c]').forEach(function(e){e.hidden=e.dataset.c!==c});
          cb.forEach(function(b){b.setAttribute('aria-pressed',b.dataset.city===c)});
          var a=uniq('a'),s=uniq('s');
          fill(fa,'전체 지역',a,Object.keys(a).sort(function(x,y){return x.localeCompare(y,'ko')}));
          fill(fs,'전체 상태',s,['준공','조성 중','계획 중','확인 중'].filter(function(k){return s[k]}),true);
          run();
        }
        function run(){
          var ok={},n=0;
          items.forEach(function(li){var d=li.dataset,m=d.c===city&&(!kind||d.k.split('|').indexOf(kind)>=0)&&(!fa.value||d.a===fa.value)&&(!fs.value||d.s===fs.value);li.hidden=!m;li.classList.remove('hit');if(m){n++;ok[d.n]=1}});
          var any=kind||fa.value||fs.value;
          pins.forEach(function(p){p.classList.toggle('on',!!any&&!!ok[p.dataset.n]);p.classList.toggle('off',!!any&&!ok[p.dataset.n])});
          tabs.forEach(function(t){t.setAttribute('aria-pressed',t.dataset.k===kind)});
          $('#res').innerHTML=city+' '+(kind||'전체')+' <b>'+n+'곳</b>';$('#none').hidden=n>0;
        }
        function go(){
          var h=location.hash.slice(1),li=h&&document.getElementById(h);
          if(h==='gimpo'){setCity('김포');return}
          if(!li||li.dataset.c!=='김포')return;
          kind='';setCity('김포');li.classList.add('hit');
          pins.forEach(function(p){p.classList.toggle('on',p.dataset.n===li.dataset.n)});
          li.scrollIntoView({block:'center'});
        }
        cb.forEach(function(b){b.addEventListener('click',function(){if(location.hash)history.replaceState(null,'',location.pathname+location.search);setCity(b.dataset.city)})});
        tabs.forEach(function(t){t.addEventListener('click',function(){kind=t.dataset.k;run()})});
        fa.addEventListener('change',run);fs.addEventListener('change',run);
        all('.gmap a[href^="#"]').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();history.replaceState(null,'',a.getAttribute('href'));go()})});
        addEventListener('hashchange',go);
        setCity('파주');go();
      })();
    </script>`,
});

// ── 산업단지 밖 공장 분포 지도 (회사명·지번 없이 약 400m 칸별 숫자만) ──
const FR = JSON.parse(await read('data/factory-regions.json'));
const toXY = (la, lo) => [Math.round((lo - 126.8) * 3571.93 - (la - 37.8) * 9.76 + 521.2), Math.round((lo - 126.8) * -5.67 - (la - 37.8) * 4446.85 + 984.6)];
const FK = [['금속', ['금속']], ['가구·목재', ['가구·목재']], ['기계', ['기계·장비']], ['플라스틱', ['플라스틱·고무']], ['전자·전기', ['전자·전기']], ['식품', ['식품']], ['인쇄·제책', ['인쇄·제책']], ['종이', ['종이']], ['섬유·의류', ['섬유·의류']], ['화학·화장품', ['화학', '화장품']], ['건자재', ['비금속·건자재']]];
const UNJ = ['신촌동', '상지석동', '연다산동', '동패동', '오도동', '산남동', '야당동', '송촌동', '하지석동', '문발동', '교하동', '와동동', '다율동', '목동동', '서패동', '당하동'];
const GCH = ['맥금동', '야동동', '검산동', '금촌동', '아동동', '금릉동'];
const ZONE = [
  ['gyoha', '교하·운정 주변', UNJ, [300, 1262], '서울과 가장 가깝고 자유로를 바로 탑니다. 신촌동과 연다산동은 출판단지 옆이라 인쇄·제책이 많고, 상지석동은 가구와 간판 공장이 모여 있습니다. 운정신도시 주거지와 가까운 곳은 소음과 차량 통행부터 확인하세요.'],
  ['gwangtan', '광탄면', ['광탄면'], [775, 1010], '파주에서 가구 공장이 가장 많은 곳입니다. 목재가구 제조업만 118곳이 등록돼 있습니다. 분수리와 용미리에 절반 가까이 모여 있고, 아직 완공된 산업단지가 없어서 필지마다 따로 확인해야 합니다.'],
  ['jori', '조리읍', ['조리읍'], [560, 1330], '금속·창호와 가구, 배전반 공장이 많습니다. 1번국도가 지나 서울 방면으로 오가기 좋습니다. 마을 안쪽 길이 좁은 곳은 대형차가 들어가는지 현장에서 봐야 합니다.'],
  ['tanhyeon', '탄현면', ['탄현면'], [235, 1080], '금속과 기계 공장이 많고 축현리에 가장 많이 모여 있습니다. 탄현·축현 산업단지가 가까워, 단지 안과 밖의 조건을 함께 비교하기 좋은 지역입니다.'],
  ['wollong', '월롱면', ['월롱면'], [425, 1012], '덕은리와 영태리에 70% 넘게 모여 있습니다. 금속과 플라스틱, 조명 공장이 많고 LCD·월롱 산업단지와 붙어 있습니다.'],
  ['paju', '파주읍', ['파주읍'], [600, 885], '금속 공장 비중이 높습니다. 백석리와 부곡리에 3분의 2 가까이 모여 있고 센트럴밸리 산업단지가 가깝습니다.'],
  ['beobwon', '법원읍', ['법원읍'], [835, 700], '금속과 함께 식품 공장이 눈에 띄는 지역입니다. 국지도 56호선으로 양주 방면과 이어집니다.'],
  ['geumchon', '금촌 주변', GCH, [400, 1160], '맥금동은 제책과 인쇄, 검산동은 종이와 빵 공장이 많습니다. 시내와 가까워 직원 출퇴근이 편합니다.'],
  ['north', '문산·파평·적성', ['문산읍', '파평면', '적성면', '군내면'], [560, 520], '공장 수는 적지만 넓은 부지를 찾을 때 함께 보는 지역입니다. 서울과 멀고 군사시설보호구역이 많아 건축 전에 협의 대상인지 확인해야 합니다.'],
];
const zones = ZONE.map(([id, name, list, xy, say]) => {
  const kinds = new Map(); const spots = new Map(); let total = 0; const size = {};
  for (const a of list) {
    const R = FR.regions[a]; if (!R) continue; total += R.outside;
    for (const [k, n] of Object.entries(R.kinds)) { const g = FK.find(([, l]) => l.includes(k))?.[0] || '기타'; kinds.set(g, (kinds.get(g) || 0) + n); }
    if (Object.keys(R.ri).length) for (const [r, n] of Object.entries(R.ri)) spots.set(r, n); else spots.set(a, R.outside);
    for (const [k, n] of Object.entries(R.size)) size[k] = (size[k] || 0) + n;
  }
  const small = (size['1~4명'] || 0) + (size['5~9명'] || 0) + (size['10~29명'] || 0);
  return { id, name, list, xy, say, total, kinds: [...kinds].filter(([k]) => k !== '기타').sort((a, b) => b[1] - a[1]), spots: [...spots].sort((a, b) => b[1] - a[1]), small: Math.round(small / total * 100) };
}).sort((a, b) => b.total - a.total);
const fTotal = zones.reduce((a, z) => a + z.total, 0);
const allOut = Object.values(FR.regions).reduce((a, x) => a + x.outside, 0);
if (allOut - fTotal > 20) throw new Error(`지역 묶음에서 빠진 공장 ${allOut - fTotal}곳`);
const cells = FR.grid.map(([a, la, lo, k]) => {
  const v = FK.map(([, l]) => l.reduce((t, g) => t + (k[FR.kinds.indexOf(g)] || 0), 0));
  return [...toXY(la, lo), Object.values(k).reduce((x, y) => x + y, 0), v];
});
const rad = (n) => (n ? Math.min(24, 3.2 * n ** 0.62) : 0).toFixed(1);
const fDate = FR.date.replace(/-/g, '.');
const kindTotal = (k) => zones.reduce((a, z) => a + (z.kinds.find((x) => x[0] === k)?.[1] || 0), 0);
const kindData = FK.map(([k]) => ({ k, n: kindTotal(k), top: zones.map((z) => [z.name, z.kinds.find((x) => x[0] === k)?.[1] || 0]).sort((a, b) => b[1] - a[1]).slice(0, 3) }));
const fMap = `<svg class="gmap fmap" viewBox="-70 110 1140 1390" role="img" aria-label="파주 산업단지 밖 공장 분포. ${zones.map((z) => `${z.name} ${z.total}곳`).join(', ')}"><path class="land" d="${LAND}Z"/><g class="road">${ROADS.map((d) => `<path d="${d}"/>`).join('')}<path class="hw" d="${HW}"/></g><g class="cells">${cells.map(([x, y, n]) => `<circle cx="${x}" cy="${y}" r="${rad(n)}"/>`).join('')}</g>${zones.map((z) => `<a href="#${z.id}" class="zl" data-z="${z.name}"><text x="${z.xy[0]}" y="${z.xy[1]}" text-anchor="middle">${z.name}<tspan x="${z.xy[0]}" dy="36" class="zn">${num(z.total)}</tspan></text></a>`).join('')}</svg>`;
const factoryMap = shell({
  title: '파주 공장 분포 지도, 업종별로 모인 지역', desc: `파주 산업단지 밖 등록공장 ${num(fTotal)}곳이 어디에 모여 있는지 업종별 지도로 보여 드립니다. 광탄 가구, 신촌동 인쇄 등 지역별 특징과 계획관리지역에 공장을 지을 때 확인할 점을 정리했습니다.`,
  url: `${SITE}/factory-map.html`, image: `${SITE}/images/guide/paju-factory-map.png`,
  ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: '파주 공장 분포 지도, 업종별로 모인 지역', dateModified: data.updated, author: { '@type': 'Organization', name: '하이탑부동산공인중개사사무소' }, mainEntityOfPage: `${SITE}/factory-map.html` }, crumbLd([['홈', `${SITE}/`], ['부동산정보', `${SITE}/info.html`], ['공장 분포 지도', `${SITE}/factory-map.html`]])] },
  body: `    <div class="g-hero"><div class="g-in">
      <nav class="g-crumb" aria-label="현재 위치"><a href="/">홈</a> › <a href="/maps.html">파주 지도</a> › 공장 분포 지도</nav>
      <div class="g-top">
        <div>
          <h1>파주 공장은<br>어디에 모여<br>있을까?</h1>
          <p class="g-lead">산업단지 밖에 등록된 공장 ${num(fTotal)}곳을 지도에 담았습니다. 업종을 누르면 같은 일을 하는 공장이 모인 곳이 보입니다.</p>
          <div class="tabs h-tabs" role="group" aria-label="업종 선택"><button type="button" class="tab" data-i="-1" aria-pressed="true">전체</button>${FK.map(([k], i) => `<button type="button" class="tab" data-i="${i}" aria-pressed="false">${k}</button>`).join('')}</div>
          <div class="f-res" aria-live="polite"><p class="h-res" id="fr">전체 <b>${num(fTotal)}곳</b></p><p id="ft">${zones.slice(0, 3).map((z) => `${z.name} ${num(z.total)}곳`).join(', ')} 순으로 많습니다.</p></div>
        </div>
        <figure class="g-map">${fMap}<figcaption>점 하나는 가로세로 약 400m 안의 공장 수입니다. 클수록 많이 모여 있습니다.</figcaption></figure>
      </div>
    </div></div>
    <main class="g-main">
      <section class="f-zones"><h2>지역별로 보기</h2>
        <nav class="f-jump" aria-label="지역 바로가기">${zones.map((z) => `<a href="#${z.id}">${z.name} <b>${num(z.total)}</b></a>`).join('')}</nav>
        ${zones.map((z) => `<article id="${z.id}"><div class="f-h"><h3>${z.name}</h3><p><b>${num(z.total)}</b>곳</p><small>직원 30명 미만 ${z.small}%</small></div><div><p>${z.say}</p>
          <div class="f-2"><div><h4>많은 업종</h4><ul class="p-bars">${z.kinds.slice(0, 5).map(([k, n]) => `<li><span>${k}</span><i><em style="width:${Math.round(n / z.kinds[0][1] * 100)}%"></em></i><b>${n}곳</b></li>`).join('')}</ul></div><div><h4>많이 모인 곳</h4><ul class="p-bars">${z.spots.slice(0, 5).map(([k, n]) => `<li><span>${k}</span><i><em style="width:${Math.round(n / z.spots[0][1] * 100)}%"></em></i><b>${n}곳</b></li>`).join('')}</ul></div></div></div></article>`).join('')}
      </section>

      <section class="split"><h2>산업단지 밖에서 확인할 5가지</h2><ol class="checks">
          <li><h3>계획관리지역이라고 다 지을 수 있는 것은 아닙니다</h3><p>성장관리계획이나 지구단위계획이 세워진 곳에만 공장과 제조업소를 새로 지을 수 있습니다. 파주시는 2024년 1월 27일부터 적용하고 있습니다. <span class="law">국토계획법 시행령 별표 20, 파주시 성장관리계획</span></p></li>
          <li><h3>구역 안이면 더 크게 지을 수도 있습니다</h3><p>계획관리지역의 건폐율은 40%에서 최대 50%, 용적률은 100%에서 최대 125%까지 완화될 수 있습니다. 조건을 갖춰야 하므로 허가 전에 확인하세요. <span class="law">파주시 성장관리계획(3차) 시행지침</span></p></li>
          <li><h3>들어가는 길의 폭을 재 보세요</h3><p>성장관리계획구역에서 공장이나 창고로 들어가는 길을 새로 낼 때는 폭이 6m 이상이어야 합니다. 기존 길을 넓혀 쓰는 경우도 있으니 대형차가 돌 수 있는지 함께 보세요. <span class="law">파주시 성장관리계획(3차) 시행지침</span></p></li>
          <li><h3>건축물대장의 용도를 확인하세요</h3><p>겉모습은 공장이어도 대장에는 창고나 근린생활시설로 되어 있는 곳이 있습니다. 용도에 따라 공장등록과 영업 인허가가 달라집니다.</p></li>
          <li><h3>폐수와 군사시설보호구역을 먼저 물어보세요</h3><p>폐수나 화학 공정이 있으면 구역 안에서도 제한될 수 있습니다. 파주는 군사시설보호구역이 많아 신축과 증축 때 군 협의가 필요한 땅이 있습니다.</p></li>
      </ol></section>

      <section class="h-guide"><div><h2>산업단지 안이 맞을 수도 있습니다</h2><p>파주 산업단지 ${parks.length}곳의 업종과 위치를 지도에서 비교해 보세요.</p></div><a href="/industrial-parks.html">산업단지 지도 보기</a></section>

      ${cta('업종과 평수, 원하는 지역을 알려주세요', '조건에 맞는 공장과 창고를 찾고, 그 자리에 들어갈 수 있는 업종인지 먼저 확인해 드립니다.')}

      <aside class="g-src"><h2>자료 출처</h2><ul>
        <li><a href="https://www.data.go.kr/data/15127647/fileData.do" target="_blank" rel="noopener noreferrer">공공데이터포털 파주시 등록공장 자료</a> (${fDate} 기준). 업종 묶음은 업종명을 기준으로 하이탑부동산이 분류했습니다.</li>
        <li><a href="https://www.paju.go.kr/www/www_02/city/city_02/city_02_07/city_02_07_01.jsp" target="_blank" rel="noopener noreferrer">파주시 성장관리계획 안내</a>, 국토의 계획 및 이용에 관한 법률 시행령 별표 20</li></ul>
        <p>공장등록을 한 곳만 센 것이라 창고와 미등록 제조업소는 들어 있지 않습니다. 산업단지 이름이 적히지 않은 공장을 모은 것이어서 단지 안 공장이 일부 섞여 있을 수 있습니다. 신축과 입주 가능 여부는 필지별로 파주시에 확인해야 합니다.</p></aside>
    </main>`,
  script: `
    <script>
      (function(){
        var D=${JSON.stringify(cells.map((c) => [c[2], ...c[3]]))},K=${JSON.stringify(kindData)},N=${fTotal},Z=${JSON.stringify(zones.map((z) => [z.name, z.total, FK.map(([k]) => z.kinds.find((x) => x[0] === k)?.[1] || 0)]))};
        var dots=[].slice.call(document.querySelectorAll('.cells circle')),tabs=[].slice.call(document.querySelectorAll('.h-tabs .tab')),lab={};
        [].slice.call(document.querySelectorAll('.zl')).forEach(function(a){lab[a.dataset.z]=a.querySelector('.zn')});
        var fr=document.getElementById('fr'),ft=document.getElementById('ft'),t0=ft.textContent;
        function show(i){
          dots.forEach(function(c,j){var n=D[j][i+1];c.setAttribute('r',n?Math.min(24,i<0?3.2*Math.pow(n,.62):5.2*Math.pow(n,.62)).toFixed(1):0)});
          tabs.forEach(function(t){t.setAttribute('aria-pressed',+t.dataset.i===i)});
          Z.forEach(function(z){lab[z[0]].textContent=(i<0?z[1]:z[2][i]).toLocaleString('ko-KR')});
          var k=i<0?{k:'전체',n:N}:K[i];fr.innerHTML=k.k+' <b>'+k.n.toLocaleString('ko-KR')+'곳</b>';
          ft.textContent=i<0?t0:k.top.map(function(x){return x[0]+' '+x[1]+'곳'}).join(', ')+' 순으로 많습니다.';
        }
        tabs.forEach(function(t){t.addEventListener('click',function(){show(+t.dataset.i)})});
      })();
    </script>`,
});
await writeFile(path.join(root, 'factory-map.html'), factoryMap);
// ── 자료 찾기 띠 (첫 화면·계약 가이드·부동산 소식과 같은 모양) ──
const findBox = `<div class="find"><form role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg><input type="search" aria-label="자료 찾기" placeholder="예: 권리금, 식품 공장" autocomplete="off" enterkeyhint="search" /><button type="submit">찾기</button></form>
          <div class="res" aria-live="polite" hidden></div>
          <p class="hot">많이 찾는 자료 <button type="button">권리금</button><button type="button">산업단지</button><button type="button">수익률</button><button type="button">토지</button><button type="button">중개보수</button></p></div>`;
const hubNav = (on) => `<nav class="hub" aria-label="부동산정보 구분">${[['/guides.html', '계약 가이드'], ['/maps.html', '파주 지도'], ['/unj3-land-map.html', '운정 단독택지'], ['/info.html', '부동산 소식'], ['/forms.html', '서식모음']].map(([u, t]) => `<a href="${u}"${u === on ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
const bandHtml = (on, h, lead) => `<div class="band"><div class="band-map" aria-hidden="true"><i></i></div><div class="band-in">
        ${hubNav(on)}
        ${h}
        <p class="lead">${lead}</p>
        ${findBox}
      </div></div>`;
const HUBV = '20261230k';
const addHub = (html) => html.replace(/(<link rel="stylesheet" href="\/park\/park\.css[^>]*>)/, `$1\n    <link rel="stylesheet" href="/hub.css?v=${V}" />`);
const hubScript = `
    <script src="/data/find.js?v=${HUBV}"></script>
    <script src="/hub.js?v=${HUBV}"></script>`;
const zMax = zones[0].total;
const KINDTAB = ['인쇄·제책', '식품', '화장품·화학', '금속·주조', '기계·전자', '가구·목재', '창고·물류', '새 공장 부지'];
const maps = addHub(shell({
  title: '파주 부동산 지도, 산업단지·공장·단독택지', desc: `파주 산업단지 ${parks.length}곳, 산업단지 밖 공장 ${num(fTotal)}곳의 분포, 운정 단독택지 지도를 한곳에서 바로 찾으세요.`,
  url: `${SITE}/maps.html`, image: OG,
  ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: '파주 지도', url: `${SITE}/maps.html` }, crumbLd([['홈', `${SITE}/`], ['파주 지도', `${SITE}/maps.html`]])] },
  body: `    ${bandHtml('/maps.html', '<h1>파주를 지도로 보세요</h1>', '산업단지와 공장이 모인 동네를 이름이나 업종으로 찾을 수 있습니다.')}
    <main class="g-main">
      ${liveHtml}

      <section class="m2">
        ${mapSvg(parks, { link: true, cls: 'hub' })}
        <div><h2>산업단지 <span class="big">${parks.length}곳</span></h2><p>지도나 이름을 누르면 가능 업종, 교통, 등록공장 명단이 열립니다. 주황 점은 진행 중인 단지입니다.</p>
          <ul class="pk">${[...parks].sort((a, b) => (a.state === '준공' ? 0 : 1) - (b.state === '준공' ? 0 : 1) || b.P.areaM2 - a.P.areaM2).map((p) => `<li><a href="${p.url}">${esc(SHORT[p.n] || p.n)}<span${p.P.progress ? ' class="lvt"' : ''}>${p.P.progress ? p.P.progress.stage : pyText(p.P.areaM2)}</span></a></li>`).join('')}</ul>
          <a class="go" href="/industrial-parks.html">업종으로 골라 보기</a></div>
      </section>

      <section><div class="m-z"><h2>내 업종에 맞는 단지</h2><p>업종을 누르면 먼저 볼 단지와 그 이유를 알려드립니다.</p></div>
        <ul class="kinds">${KINDTAB.map((k, i) => `<li><a href="/guide/paju-industrial-park-by-industry.html#i${i + 1}">${k}</a></li>`).join('')}</ul>
      </section>

      <section class="m-z"><h2>산업단지 밖 공장 <span class="big">${num(fTotal)}곳</span></h2><p>파주 공장의 대부분은 산업단지 밖에 있습니다. 지역을 누르면 많은 업종과 동네를 볼 수 있습니다.</p>
        <ul class="zs">${zones.map((z) => `<li><a href="/factory-map.html#${z.id}">${z.name}<i style="width:${(z.total / zMax * 100).toFixed(1)}%"></i><em>${num(z.total)}</em></a></li>`).join('')}</ul>
        <a class="go" href="/factory-map.html">업종별 분포 지도 보기</a>
      </section>

      ${cta('원하는 자리를 알려주세요', '업종과 평수, 지역을 알려주시면 맞는 자리와 매물을 함께 찾아 드립니다.')}
    </main>`,
  script: hubScript,
}));
await writeFile(path.join(root, 'maps.html'), maps);

// 어두운 띠에 깔리는 점 지도(실제 공장 분포)
await writeFile(path.join(root, 'images', 'paju-dots.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-70 60 1300 1440"><path d="${LAND}Z" fill="#122d6b"/><g fill="none" stroke="#1e3f8a" stroke-width="7" stroke-linecap="round">${ROADS.map((d) => `<path d="${d}"/>`).join('')}</g><g fill="#C9A84C" fill-opacity=".75">${cells.map((c) => `<circle cx="${c[0]}" cy="${c[1]}" r="${rad(c[2])}"/>`).join('')}</g></svg>\n`);

// 자료 찾기 목록: [제목, 주소, 분류, 설명, 찾는 말]
const formSrc = await read('forms.html');
const forms = [...formSrc.slice(formSrc.indexOf('const FORMS = ['), formSrc.indexOf('const CATS')).matchAll(/title:'([^']+)',\s*when:'([^']*)'/g)].map(([, t, w]) => [t, w.replace(/<[^>]+>/g, '')]);
if (forms.length < 15) throw new Error('forms.html 서식 목록을 읽지 못했습니다');
const G = '/guide/paju-industrial-park-by-industry.html';
const find = [
  ['신축상가 분양 수익률 계산', '/guide/new-shop-check.html', '상가 가이드', '분양가와 월세를 넣어 수익률과 공실을 계산하고 계약 전 7가지를 확인합니다.', '분양 상가분양 투자 공실 임차인 선임대 수익보장 업종제한 독점 부가세 취득세 신탁'],
  ['상가 임대차·권리금 확인', '/guide/shop-lease-check.html', '상가 가이드', '보증금과 월세로 환산보증금을 계산하고 권리금 보호와 업종 제한을 확인합니다.', '임차 창업 가게 점포 월세 인상 5% 갱신 10년 원상복구 관리비 상가임대차보호법'],
  ['상가 수익률 계산기', '/calculator.html#yield', '계산기', '매매가, 보증금, 월세, 대출로 실투자 수익률을 계산합니다.', '투자 매매 대출 이자 취득세'],
  ['임대료 인상 한도 계산', '/calculator.html#raise', '계산기', '갱신할 때 올릴 수 있는 금액을 계산합니다.', '월세 전세 5% 증액 갱신'],
  ['전월세 전환 계산', '/calculator.html#conv', '계산기', '전세를 월세로, 월세를 전세로 바꿔 계산합니다.', '전환율 보증금'],
  ['중개보수 계산', '/calculator.html#fee', '계산기', '매매와 임대차 중개보수 상한을 계산합니다.', '복비 중개수수료 수수료 부동산비'],
  ['파주 산업단지 지도', '/industrial-parks.html', '지도', `산업단지 ${parks.length}곳을 업종과 지역으로 골라 봅니다.`, '산단 공단 공장 입주기업 분양'],
  ['김포 산업단지 지도', '/industrial-parks.html#gimpo', '지도', `산업단지 ${gimpo.length}곳의 위치, 면적, 가능 업종을 봅니다.`, '산단 공단 공장 학운 양촌 분양'],
  ['산업단지 밖 공장 분포 지도', '/factory-map.html', '지도', `등록공장 ${num(fTotal)}곳이 어느 동네에 모여 있는지 봅니다.`, '개별입지 계획관리 성장관리 제조업소'],
  ['업종에 맞는 산업단지 고르기', G, '공장 가이드', '업종별로 먼저 볼 단지와 입주계약 주의점을 봅니다.', '산단 입주계약 유치업종 제조업'],
  ...[['인쇄·제책 공장', '출판 인쇄소'], ['식품 공장', '식료품 음식 제조 haccp 해썹'], ['화장품·화학 공장', '플라스틱'], ['금속·주조 공장', '철 용접 창호'], ['기계·전자 공장', '전기 장비'], ['가구·목재 공장', '인테리어'], ['창고·물류', '물류창고 택배'], ['새 공장 부지', '신축 공장용지 분양']].map(([t, w], i) => [`${t}에 맞는 산업단지`.replace('부지에 맞는', '부지가 있는'), `${G}#i${i + 1}`, '공장 가이드', '', w]),
  ['공장·창고 계약 전 확인할 5가지', '/guides.html#paju-factory-check', '공장 가이드', '건축물대장 용도, 업종, 전력과 층고, 대형차 진입, 위반건축물을 확인합니다.', '임대 매매 동력 호이스트 제조업소'],
  ['토지 매매 전 확인할 4가지', '/guides.html#paju-land-check', '토지 가이드', '용도지역, 도로, 군사시설 보호구역, 농지 취득 조건을 확인합니다.', '땅 맹지 개발행위 농지 농취증 전 답 임야'],
  ['운정 단독택지 지도', '/unj3-land-map.html', '지도', '운정신도시 단독주택용지의 블록과 위치를 봅니다.', '운정3지구 이주자택지 점포겸용 주택지 토지 땅'],
  ['오피스텔 전·월세 계약 전 확인', '/guides.html#unjeong-officetel-check', '오피스텔 가이드', '전입신고, 근저당과 신탁, 관리비를 확인합니다.', '원룸 전세 월세 확정일자 보증보험'],
  ['계약서 쓰기 전 등기부와 특약 확인', '/guides.html#contract-special-terms', '계약 가이드', '등기부 재발급, 본인과 대리인 확인, 안전 특약을 정리했습니다.', '등기부등본 근저당 위임장 계약금'],
  ...forms.map(([t, w]) => [t, `/forms.html?q=${encodeURIComponent(t)}`, '서식', w, '양식 서류 계약서'.replace(/계약서/.test(t) ? '' : ' 계약서', '')]),
  ...parks.map((p) => [`${FULL(p.n).replace(/^파주\s?/, '')}`, p.url, '산업단지', [p.area, pyText(p.P.areaM2), p.state === '준공' ? '' : p.state].filter(Boolean).join(', '), `${p.n} 파주 산단 공장 ${p.kinds.join(' ')}`]),
  ...gimpo.map((p) => [`김포 ${p.n} 산업단지`, `/industrial-parks.html#${p.P.slug}`, '산업단지', [p.area, pyText(p.P.areaM2), p.state === '준공' ? '' : p.state].filter(Boolean).join(', '), `산단 공장 ${p.kinds.join(' ')}`]),
  ...zones.map((z) => [`${z.name} 공장`, `/factory-map.html#${z.id}`, '공장 분포', `등록공장 ${num(z.total)}곳, ${z.kinds.slice(0, 3).map(([k]) => k).join(', ')} 순으로 많습니다.`, z.list.join(' ')]),
  ['공장·창고 매물', '/factory-warehouse.html', '매물', '', '임대 매매'], ['상가·사무실 매물', '/commercial-office.html', '매물', '', '임대 매매 점포'], ['토지 매물', '/land.html', '매물', '', '땅 매매'], ['아파트·오피스텔 매물', '/residential.html', '매물', '', '전세 월세 매매 주택'], ['건물·빌딩 매물', '/building.html', '매물', '', '매매 투자 꼬마빌딩'],
  ['부동산 최신 소식', '/info.html', '소식', '파주 소식과 시장·정책 뉴스를 봅니다.', '뉴스 정책 금리 세금 GTX 교통'], ['LH 토지공고', '/info.html', '소식', '경기도권 LH 토지 공급 공고를 봅니다.', '청약 분양 공급 땅'],
  ['실거래가 조회', 'https://rt.molit.go.kr/', '공식 조회', '국토교통부 사이트로 이동합니다.', '시세 매매가 아파트'], ['토지이음 (토지이용계획)', 'https://www.eum.go.kr/', '공식 조회', '용도지역과 규제를 확인하는 공식 사이트입니다.', '용도지역 건폐율 토지'], ['팩토리온 (공장설립)', 'https://www.factoryon.go.kr/', '공식 조회', '공장등록과 설립을 확인하는 공식 사이트입니다.', '공장등록'],
  ['오시는 길', '/#contact', '하이탑', '파주시 책향기로 830, 1층', '위치 주소 운정역 주차 약도'], ['매도·매수 상담의뢰', '/write-consult.html?type=sell', '하이탑', '', '상담 문의 내놓기 팔기'],
];
await writeFile(path.join(root, 'data', 'find.js'), `/* 자동 생성: scripts/build-park-pages.mjs */\nwindow.HITOP_FIND=${JSON.stringify(find)};\n`);
console.log('[find]', find.length, 'forms', forms.length);


console.log('[factory-map]', fTotal, allOut, zones.map((z) => `${z.name} ${z.total}`).join(' / '));

await mkdir(path.join(root, 'park'), { recursive: true });
await writeFile(path.join(root, 'industrial-parks.html'), hub);
for (const k of parks) { if (!k.P.slug) throw new Error(`slug 없음: ${k.n}`); await writeFile(path.join(root, 'park', `${k.P.slug}.html`), page(k)); }
await writeFile(path.join(root, 'park', 'urls.json'), `${JSON.stringify(['/industrial-parks.html', '/factory-map.html', '/maps.html', ...parks.map((p) => p.url)])}\n`);
console.log(`[parks] ${parks.length} pages, ${(totalM2 / 1e6).toFixed(1)}km2`);
for (const p of parks) console.log(p.n, p.state, p.area, p.kinds.join(','), p.co.length);
