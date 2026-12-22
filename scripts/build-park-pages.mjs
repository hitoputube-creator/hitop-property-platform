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
const V = '20261222b';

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
const header = abs(cut('    <div class="top-bar">', '    <section class="info-hero-v2">'));
const footer = abs(info.slice(info.indexOf('    <footer class="site-footer-v2">'), info.indexOf('    </footer>') + 14));
if (header.length < 500 || footer.length < 500) throw new Error('info.html 머리글/바닥글을 찾지 못했습니다');

// 약도 좌표: 파주시 산업단지 위치도(images/parks/paju-parks-overview.jpg) 기준. [x, y, 이름표 위치]
const POS = {
  문발1: [195, 1292, 2, -28, 'middle'], 문발2: [226, 1308, 26, 12], '출판문화정보 국가산단': [125, 1376, 26, 12], 오산: [655, 1105, 26, 12],
  '탄현 국가산단': [292, 858, -26, -16, 'end'], 금파: [672, 432, 26, 12], 탄현: [140, 1015, 26, 12], LCD: [385, 932, 26, 14], 월롱: [447, 842, -24, 20, 'end'],
  당동: [448, 690, -24, -14, 'end'], 선유: [555, 720, 26, 12], 신촌: [142, 1286, -24, 12, 'end'], 축현: [322, 964, 0, 48, 'middle'], 적성: [908, 225, 26, 12],
  법원1: [792, 812, 26, 24], 법원2: [732, 790, 0, -26, 'middle'], 축현2: [300, 896, -26, 12, 'end'], 스튜디오시티: [430, 808, -24, -14, 'end'],
  콘텐츠월드: [700, 328, 26, 12], 센트럴밸리: [518, 842, 26, 14],
};
const SHORT = { '출판문화정보 국가산단': '출판문화정보', '희망프로젝트 2단계': '희망프로젝트 2단계' };
const FULL = (n) => ({ '출판문화정보 국가산단': '파주출판문화정보 국가산업단지', '탄현 국가산단': '파주탄현 중소기업전용 국가산업단지', LCD: '파주LCD산업단지', 센트럴밸리: '파주 센트럴밸리 산업단지', 운정테크노밸리: '운정테크노밸리 산업단지', 캠프스탠턴: '캠프스탠턴 산업단지', '희망프로젝트 2단계': '파주 희망프로젝트 2단계 산업단지', 스튜디오시티: '파주 스튜디오시티 산업단지', 콘텐츠월드: '파주 콘텐츠월드 산업단지' }[n] || `파주 ${n}산업단지`);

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
    const body = `<circle class="hit" r="30"/><circle class="dot" r="14"/><text x="${dx}" y="${dy}" text-anchor="${a}">${SHORT[n] || n}</text>`;
    const at = `class="pin${n === on ? ' on' : ''}" data-n="${n}" transform="translate(${x} ${y})"`;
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
    <link rel="icon" href="/favicon.ico" sizes="any" />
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
    <link rel="stylesheet" href="/style.css?v=20261201-seo1" />
    <link rel="stylesheet" href="/guide/guide.css?v=${V}d" />
    <link rel="stylesheet" href="/park/park.css?v=${V}" />
  </head>
  <body class="guide-page">
${header}
${body}
${footer}
    <script src="/app.js?v=20261203-board3"></script>${script}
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
const occ = (P, l) => (P.occupancy || []).find((o) => o.label === l)?.value;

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
      <nav class="g-crumb" aria-label="현재 위치"><a href="/">홈</a> › <a href="/info.html">부동산정보</a> › <a href="/industrial-parks.html">산업단지</a></nav>
      <div class="g-top p-top">
        <div>
          <h1>${full}</h1>
          <p class="g-lead">${esc(P.location)}${kindText ? `<br><strong>${kindText}</strong>` : ''}</p>
          <div class="p-facts">${facts.map(([a, b, c]) => `<div><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('')}</div>
          <div class="g-btns"><a class="b1" href="tel:${TEL}">전화 ${TEL}</a><a class="b2" href="${KAKAO}" target="_blank" rel="noopener noreferrer">카카오 상담</a></div>
        </div>
        ${POS[n] ? `<figure class="g-map">${mapSvg(parks, { on: n, cls: 'one' })}<figcaption>파주시 산업단지 위치도를 바탕으로 그린 약도입니다.</figcaption></figure>` : `<div class="p-nomap"><b>${planned ? '아직 계획 단계입니다' : '위치 확인 중'}</b><p>세부 구역이 고시되면 지도에 표시하겠습니다.</p></div>`}
      </div>
    </div></div>
    <main class="g-main">
      <section class="p-say"><h2>하이탑이 보는 ${esc(SHORT[n] || n)}</h2><p>${esc(P.hitopComment)}</p></section>

      <section class="split"><h2>들어올 수 있는 업종</h2><div>
        ${P.industries.length ? `<ul class="p-ind">${P.industries.map((i) => { const [a, b] = i.name.split(' · 배치 ').length > 1 ? i.name.split(' · 배치 ') : i.name.split(/ · (?=[\d통산])/); return `<li>${esc(a)}${b ? ` <b>${esc(b)}</b>` : ''}${i.code ? `<small>${esc(i.code)}</small>` : ''}</li>`; }).join('')}</ul>` : wait(planned ? '산업단지계획이 승인된 뒤에 정해집니다.' : '공개된 자료에서 유치업종을 찾지 못했습니다. 관리기본계획으로 확인해 드립니다.')}
        ${P.industriesNote && P.industries.length ? `<p class="p-note">${esc(P.industriesNote)}</p>` : ''}
        ${P.industries.length ? '<p class="p-note">유치업종에 들어 있어도 폐수·소음 같은 조건 때문에 입주가 제한될 수 있습니다.</p>' : ''}
      </div></section>
${co.length >= 10 ? `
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
        ${P.landUseNote ? `<p class="p-note">${esc(P.landUseNote)}</p>` : ''}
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
  return shell({ title: `${full} 업종·위치·입주기업`, desc, url: SITE + k.url, image: OG, body,
    ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'Place', name: P.officialName, address: `경기도 ${P.location}`, description: P.hitopComment, url: SITE + k.url }, crumbLd([['홈', `${SITE}/`], ['산업단지', `${SITE}/industrial-parks.html`], [full, SITE + k.url]])] } });
};

// ── 종합정보 첫 화면 ─────────────────────────────
const cnt = (s) => parks.filter((p) => p.state === s).length;
const totalM2 = parks.reduce((a, p) => a + p.P.areaM2, 0);
const areas = [...new Set(parks.map((p) => p.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
const listRow = (p) => `<li data-n="${p.n}" data-k="${p.kinds.join('|')}" data-a="${p.area}" data-s="${p.state}"><a href="${p.url}"><b>${esc(SHORT[p.n] || p.n)}</b><span class="l-w">${esc(p.area || '구역 미정')}</span><span class="l-a">${pyText(p.P.areaM2)}</span><span class="l-k">${p.n === '오산' ? '인쇄 관련업 전용' : p.kinds.length ? p.kinds.map((x) => `<span class="nw">${x}</span>`).join(', ') : p.state === '계획 중' ? '승인 후 결정' : '업종 확인 중'}</span><span class="l-s s${['준공', '조성 중', '계획 중'].indexOf(p.state)}">${p.state}</span></a></li>`;
const hub = shell({
  title: '파주 산업단지 24곳 지도·업종·입주기업', desc: `파주 산업단지 ${parks.length}곳을 지도에서 찾고 업종, 지역, 상태로 걸러 보세요. 단지별 가능 업종, 교통, 등록공장 명단을 정리했습니다.`,
  url: `${SITE}/industrial-parks.html`, image: OG,
  ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: '파주 산업단지 종합정보', url: `${SITE}/industrial-parks.html` }, { '@type': 'ItemList', itemListElement: parks.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: FULL(p.n), url: SITE + p.url })) }, crumbLd([['홈', `${SITE}/`], ['부동산정보', `${SITE}/info.html`], ['산업단지', `${SITE}/industrial-parks.html`]])] },
  body: `    <div class="g-hero"><div class="g-in">
      <nav class="g-crumb" aria-label="현재 위치"><a href="/">홈</a> › <a href="/info.html">부동산정보</a> › 산업단지</nav>
      <div class="g-top">
        <div>
          <h1>파주 산업단지<br>${parks.length}곳, 지도에서<br>찾으세요</h1>
          <p class="g-lead">만드시는 것을 고르면 들어갈 수 있는 단지가 지도에 켜집니다. 단지를 누르면 자세한 자료가 열립니다.</p>
          <div class="tabs h-tabs" role="group" aria-label="업종 선택"><button type="button" class="tab" data-k="" aria-pressed="true">전체</button>${KIND.map(([k]) => `<button type="button" class="tab" data-k="${k}" aria-pressed="false">${k}</button>`).join('')}</div>
          <p class="h-res" id="res" aria-live="polite">전체 <b>${parks.length}곳</b></p>
        </div>
        <figure class="g-map">${mapSvg(parks, { link: true, cls: 'hub' })}<figcaption>파주시 산업단지 위치도를 바탕으로 그린 약도입니다. 계획 중인 ${cnt('계획 중')}곳은 구역이 확정되면 표시합니다.</figcaption></figure>
      </div>
    </div></div>
    <main class="g-main">
      <section class="h-list">
        <div class="h-head"><h2>단지 목록</h2>
          <div class="h-f"><label><span>지역</span><select id="fa"><option value="">전체 지역</option>${areas.map((a) => `<option>${a}</option>`).join('')}</select></label><label><span>상태</span><select id="fs"><option value="">전체 상태</option><option value="준공">준공 ${cnt('준공')}</option><option value="조성 중">조성 중 ${cnt('조성 중')}</option><option value="계획 중">계획 중 ${cnt('계획 중')}</option></select></label></div>
        </div>
        <ul id="list">${parks.map(listRow).join('')}</ul>
        <p class="p-wait" id="none" hidden>조건에 맞는 단지가 없습니다. 지역이나 상태를 바꿔 보세요.</p>
      </section>

      <section class="h-guide"><div><h2>어느 단지가 맞는지 모르시겠다면</h2><p>업종별로 먼저 볼 단지와 입주계약 전에 확인할 5가지를 정리했습니다.</p></div><a href="/guide/paju-industrial-park-by-industry.html">업종별 추천 보기</a></section>

      ${cta('찾는 조건을 알려주세요', '업종과 필요한 평수를 알려주시면 들어갈 수 있는 단지와 매물을 함께 확인해 드립니다.')}

      <aside class="g-src"><h2>자료 출처</h2><ul>
        <li><a href="https://www.paju.go.kr/www/www_02/city/city_indus/city_indus_00/city_indus_00_03.jsp" target="_blank" rel="noopener noreferrer">파주시 산업단지 현황</a></li>
        <li><a href="https://www.gg.go.kr/return/contents/contents.do?ciIdx=1371&amp;menuId=3755" target="_blank" rel="noopener noreferrer">경기도 산업단지 현황</a></li>
        <li><a href="https://www.data.go.kr/data/15127647/fileData.do" target="_blank" rel="noopener noreferrer">공공데이터포털 파주시 등록공장 자료</a> (${esc(comp.date.replace(/-/g, '.'))} 기준)</li>
        <li><a href="https://www.factoryon.go.kr/" target="_blank" rel="noopener noreferrer">팩토리온</a>, <a href="https://www.eum.go.kr/" target="_blank" rel="noopener noreferrer">토지이음</a></li></ul>
        <p>하이탑부동산 정리, ${data.updated.replace(/-/g, '.')} 기준. 입주 가능 여부는 관리기관 확인으로 최종 결정됩니다.</p></aside>
    </main>`,
  script: `
    <script>
      (function(){
        var $=function(s){return document.querySelector(s)},all=function(s){return [].slice.call(document.querySelectorAll(s))};
        var tabs=all('.h-tabs .tab'),items=all('#list li'),pins=all('.gmap .pin'),fa=$('#fa'),fs=$('#fs'),kind='';
        function run(){
          var ok={},n=0;
          items.forEach(function(li){var d=li.dataset,m=(!kind||d.k.split('|').indexOf(kind)>=0)&&(!fa.value||d.a===fa.value)&&(!fs.value||d.s===fs.value);li.hidden=!m;if(m){n++;ok[d.n]=1}});
          var any=kind||fa.value||fs.value;
          pins.forEach(function(p){p.classList.toggle('on',!!any&&!!ok[p.dataset.n]);p.classList.toggle('off',!!any&&!ok[p.dataset.n])});
          tabs.forEach(function(t){t.setAttribute('aria-pressed',t.dataset.k===kind)});
          $('#res').innerHTML=(kind||'전체')+' <b>'+n+'곳</b>';$('#none').hidden=n>0;
        }
        tabs.forEach(function(t){t.addEventListener('click',function(){kind=t.dataset.k;run()})});
        fa.addEventListener('change',run);fs.addEventListener('change',run);
      })();
    </script>`,
});

await mkdir(path.join(root, 'park'), { recursive: true });
await writeFile(path.join(root, 'industrial-parks.html'), hub);
for (const k of parks) { if (!k.P.slug) throw new Error(`slug 없음: ${k.n}`); await writeFile(path.join(root, 'park', `${k.P.slug}.html`), page(k)); }
await writeFile(path.join(root, 'park', 'urls.json'), `${JSON.stringify(['/industrial-parks.html', ...parks.map((p) => p.url)])}\n`);
console.log(`[parks] ${parks.length} pages, ${(totalM2 / 1e6).toFixed(1)}km2`);
for (const p of parks) console.log(p.n, p.state, p.area, p.kinds.join(','), p.co.length);
