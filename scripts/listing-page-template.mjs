// 매물 소개 페이지(정적 HTML) 디자인. build-listing-pages.mjs가 계산한 값만 받아서 그린다.
// 비공개 정보(동·호수, 소유주·임차인, 연락처)는 여기까지 오지 않는다. public_listings 뷰에서 이미 빠진다.

const esc = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escJsonLd = (value) => JSON.stringify(value).replace(/<\/script/gi, '<\\/script');

const TEL = '031-949-8969';
const KAKAO = 'https://open.kakao.com/o/snAYglwi';
const KAKAO_MAP_KEY = '0cf11ac4a1f56654aa6b7f66b7b0d05f';

const ICON = {
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24 11.47 11.47 0 003.58.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11.47 11.47 0 00.57 3.58 1 1 0 01-.25 1.01l-2.2 2.2z"/></svg>',
  kakao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C7.03 3 3 6.36 3 10.5c0 2.64 1.57 4.96 3.94 6.35L5.98 20l3.7-2.15c.74.12 1.52.18 2.32.18 4.97 0 9-3.36 9-7.5S16.97 3 12 3z"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a1 1 0 010-1.4l3.4-3.4a3 3 0 114.2 4.2l-2 2a1 1 0 01-1.4-1.4l2-2a1 1 0 10-1.4-1.4l-3.4 3.4a1 1 0 01-1.4 0zm2.8-2.8a1 1 0 010 1.4L10 15.4a3 3 0 11-4.2-4.2l2-2a1 1 0 011.4 1.4l-2 2a1 1 0 101.4 1.4l3.4-3.4a1 1 0 011.4 0z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z"/></svg>',
};

// 사진이 없을 때 쓰는 종류별 그림
const illustration = (kind, floorNo, totalFloors) => {
  if (kind === 'land') {
    return `<svg class="art" viewBox="0 0 420 320" role="img" aria-label="토지 그림">
  <polygon points="20,270 120,120 400,120 400,270" fill="#2f7a55"/>
  <polygon points="60,260 140,135 370,135 370,260" fill="none" stroke="#8ff0c6" stroke-width="4" stroke-dasharray="14 10"/>
  <circle cx="240" cy="78" r="36" fill="#fff"/><circle cx="240" cy="78" r="14" fill="#1f8f63"/>
  <path d="M214 98 L240 172 L266 98 Z" fill="#fff"/>
  <line x1="0" y1="272" x2="420" y2="272" stroke="#cfe0f5" stroke-width="3"/></svg>`;
  }
  if (kind === 'factory') {
    return `<svg class="art" viewBox="0 0 420 320" role="img" aria-label="공장·창고 그림">
  <polygon points="30,270 30,140 120,90 120,140 210,90 210,140 300,90 300,140 390,140 390,270" fill="#2a66b0"/>
  <rect x="320" y="40" width="32" height="110" fill="#173f72"/>
  <rect x="70" y="190" width="120" height="80" fill="#cfe0f5"/>
  <g stroke="#9bb5d6" stroke-width="3"><line x1="70" y1="210" x2="190" y2="210"/><line x1="70" y1="230" x2="190" y2="230"/><line x1="70" y1="250" x2="190" y2="250"/></g>
  <rect x="230" y="170" width="130" height="40" fill="#cfe0f5"/>
  <line x1="0" y1="272" x2="420" y2="272" stroke="#cfe0f5" stroke-width="3"/></svg>`;
  }
  const floors = Math.max(3, Math.min(8, totalFloors || Math.max(4, floorNo || 0)));
  const fh = Math.min(48, Math.floor(220 / floors));
  const top = 270 - floors * fh - 12;
  let s = '';
  for (let i = 0; i < floors; i += 1) {
    const n = floors - i;
    const y = top + 8 + i * fh;
    const lit = n === floorNo;
    s += `<rect x="104" y="${y}" width="214" height="${fh - 12}" rx="2" fill="${lit ? '#8ff0c6' : '#cfe0f5'}"/>`;
    for (let k = 1; k < 5; k += 1) s += `<line x1="${104 + k * 42.8}" y1="${y}" x2="${104 + k * 42.8}" y2="${y + fh - 12}" stroke="${lit ? '#1f8f63' : '#fff'}" stroke-width="2"/>`;
    if (lit) s += `<path d="M334 ${y + (fh - 12) / 2} l16 -12 h52 v24 h-52 z" fill="#1f8f63"/><text x="378" y="${y + (fh - 12) / 2 + 6}" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">${n}층</text>`;
  }
  return `<svg class="art" viewBox="0 0 420 320" role="img" aria-label="건물 그림${floorNo ? `, ${floorNo}층이 매물` : ''}">
  <rect x="88" y="${top}" width="244" height="${270 - top}" fill="#2a66b0"/>
  <rect x="76" y="${top - 12}" width="268" height="16" rx="3" fill="#173f72"/>
  ${s}
  <line x1="10" y1="272" x2="410" y2="272" stroke="#cfe0f5" stroke-width="3"/></svg>`;
};

const head = (p) => `<!doctype html>
<html lang="ko">
<head>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-Z8XP3W0Z8G"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-Z8XP3W0Z8G');</script>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(p.pageTitle)}</title>
<meta name="description" content="${esc(p.description)}" />
<meta name="keywords" content="${esc(p.keywords)}" />
<link rel="canonical" href="${esc(p.url)}" />
<meta name="robots" content="index,follow" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<meta name="theme-color" content="#12335a" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="하이탑부동산" />
<meta property="og:locale" content="ko_KR" />
<meta property="og:title" content="${esc(p.ogTitle)}" />
<meta property="og:description" content="${esc(p.ogDescription)}" />
<meta property="og:url" content="${esc(p.url)}" />
<meta property="og:image" content="${esc(p.ogImage)}" />
${p.ogImageGenerated ? '<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n' : ''}<meta property="og:image:alt" content="${esc(p.ogTitle)} · 하이탑부동산 ${TEL}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(p.ogTitle)}" />
<meta name="twitter:description" content="${esc(p.ogDescription)}" />
<meta name="twitter:image" content="${esc(p.ogImage)}" />
<script type="application/ld+json">${escJsonLd(p.jsonLd)}</script>
<link rel="preconnect" href="https://cdn.jsdelivr.net" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css" />
<style>
:root{--navy:#12335a;--blue:#1d4f91;--blue2:#2a66b0;--sky:#eaf1fa;--sky2:#cfe0f5;--ink:#0f2a4a;--soft:#4a5d75;--line:#dfe6ef;--green:#1f8f63;--mint:#8ff0c6;--warn:#9a5b00;color-scheme:light}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:76px;-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.65 Pretendard,"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;overflow-x:clip;word-break:keep-all;overflow-wrap:anywhere}
img{max-width:100%;display:block}
a{color:inherit}
.band{padding:clamp(32px,5vw,64px) max(5vw,16px)}
.wrap{max-width:1160px;margin:0 auto}
.top{position:sticky;top:0;z-index:20;background:var(--navy);color:#fff}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px max(5vw,16px);max-width:none}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:19px;text-decoration:none}
.brand img{width:38px;height:38px;background:#fff;border-radius:9px;padding:3px}
.top nav{display:flex;align-items:center;gap:8px}
.top nav .list{color:var(--sky2);text-decoration:none;font-weight:600;padding:8px 10px;border-radius:8px}
.top nav .list:hover{background:rgba(255,255,255,.08)}
.top .call{display:inline-flex;align-items:center;gap:6px;background:#fff;color:var(--navy);text-decoration:none;font-weight:800;padding:8px 16px;border-radius:999px;min-height:44px}
.top .call svg{width:18px;height:18px;fill:currentColor}
.hero{background:linear-gradient(118deg,var(--navy),var(--blue));color:#fff}
.hero .wrap{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:clamp(22px,4vw,56px);align-items:center}
.loc{display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.12);color:var(--sky2);font-weight:600;padding:6px 14px;border-radius:999px;font-size:15px;margin:0 0 16px}
h1{font-size:clamp(30px,4.6vw,48px);line-height:1.18;margin:0 0 18px;font-weight:800;letter-spacing:-.02em}
.price{font-size:clamp(34px,5.6vw,56px);font-weight:800;color:var(--mint);line-height:1.08;margin:0;letter-spacing:-.01em}
.sub{margin:10px 0 0;font-size:18px;color:#e6eefa}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
.chip{display:inline-block;background:var(--green);color:#fff;font-weight:700;padding:8px 16px;border-radius:999px;font-size:16px}
.chip.ghost{background:rgba(255,255,255,.14);color:#fff}
.photo{position:relative;border-radius:18px;overflow:hidden;background:#0d2440;aspect-ratio:4/3;box-shadow:0 18px 40px rgba(5,18,36,.35)}
.photo img{width:100%;height:100%;object-fit:cover}
.photo button{position:absolute;right:12px;bottom:12px;font:inherit;font-weight:700;font-size:15px;background:rgba(10,25,45,.78);color:#fff;border:0;border-radius:999px;padding:9px 16px;min-height:44px;cursor:pointer}
.art{width:100%;height:auto;max-height:380px}
.thumbs{display:flex;gap:10px;overflow-x:auto;padding:16px 0 4px;scrollbar-width:thin}
.thumbs button{flex:0 0 auto;width:112px;aspect-ratio:4/3;border:2px solid transparent;border-radius:10px;overflow:hidden;padding:0;cursor:pointer;background:#0d2440}
.thumbs button[aria-current="true"]{border-color:var(--mint)}
.thumbs img{width:100%;height:100%;object-fit:cover}
h2{font-size:clamp(23px,2.8vw,30px);line-height:1.25;margin:0 0 22px;letter-spacing:-.01em}
.pts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;list-style:none;padding:0;margin:0}
.pts li{background:var(--sky);border-radius:16px;padding:22px 22px 22px 20px;display:flex;gap:14px;align-items:flex-start;font-size:18px;font-weight:700;line-height:1.45}
.pts li svg{flex:0 0 auto;width:30px;height:30px;fill:#fff;background:var(--green);border-radius:50%;padding:5px}
.money{background:var(--sky)}
.figs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:26px}
.figs div{background:#fff;border-radius:14px;padding:16px}
.figs small{display:block;color:var(--soft);font-size:14px}
.figs strong{font-size:clamp(19px,2.3vw,25px);font-weight:800}
.bars{display:grid;gap:14px}
.bar{display:grid;grid-template-columns:10em minmax(0,1fr);gap:12px;align-items:center}
.bar i{height:46px;border-radius:10px;background:var(--blue);color:#fff;font-style:normal;font-weight:800;font-size:18px;padding:0 14px;display:flex;align-items:center;white-space:nowrap;min-width:9em}
.bar.loan i{background:var(--green)}
.bar p{margin:0;font-weight:700}
.bar p small{display:block;font-weight:400;color:var(--soft);font-size:14px}
.fine{color:var(--soft);font-size:14px;margin:16px 0 0}
.info{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:clamp(22px,4vw,48px);align-items:start}
dl{display:grid;grid-template-columns:8.5em minmax(0,1fr);margin:0;border-top:2px solid var(--ink)}
dt,dd{padding:12px 4px;border-bottom:1px solid var(--line);margin:0}
dt{color:var(--soft)}
dd{font-weight:600}
dd.ask{color:var(--warn);font-weight:500}
.more{margin:28px 0 0;padding:0;list-style:none}
.more li{padding:10px 0 10px 26px;border-bottom:1px dashed var(--line);position:relative}
.more li::before{content:"";position:absolute;left:4px;top:19px;width:10px;height:10px;border-radius:50%;background:var(--green)}
.place{background:var(--sky);border-radius:18px;padding:22px}
.place .lbl{color:var(--soft);margin:0;font-size:15px}
.place strong{font-size:24px;display:block;margin:2px 0 8px}
.place p{margin:0}
#map{height:280px;border-radius:14px;margin-top:16px;background:#dbe6f3 center/cover;overflow:hidden}
.cta{background:var(--navy);color:#fff;text-align:center}
.cta h2{color:#fff;margin-bottom:10px}
.cta .lead{color:var(--sky2);margin:0 0 24px}
.btns{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}
.btn{font:inherit;font-weight:800;font-size:17px;border:0;border-radius:999px;padding:14px 24px;min-height:54px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:8px}
.btn svg{width:20px;height:20px;fill:currentColor}
.btn.tel{background:#fff;color:var(--navy)}
.btn.kakao{background:#fee500;color:#191919}
.btn.copy{background:transparent;color:#fff;box-shadow:inset 0 0 0 2px #8fb0d8}
.btn:focus-visible,.top a:focus-visible,.thumbs button:focus-visible,.photo button:focus-visible{outline:3px solid var(--mint);outline-offset:3px}
#msg{min-height:1.6em;color:var(--sky2);margin:16px 0 0}
.office{background:#081a30;color:#b9c8dc;font-size:14px;padding:26px max(5vw,16px) 40px;line-height:1.85}
.office b{color:#fff}
.office a{color:#fff}
.dock{display:none}
dialog{border:0;padding:0;background:transparent;max-width:min(1100px,96vw);max-height:92vh}
dialog::backdrop{background:rgba(4,12,24,.88)}
dialog img{max-height:84vh;width:auto;margin:0 auto;border-radius:10px}
dialog .nav{display:flex;justify-content:space-between;gap:10px;margin-top:10px}
dialog button{font:inherit;font-weight:700;background:#fff;color:var(--navy);border:0;border-radius:999px;padding:10px 18px;min-height:44px;cursor:pointer}
@media(max-width:860px){.hero .wrap,.info{grid-template-columns:minmax(0,1fr)}.pts{grid-template-columns:minmax(0,1fr)}.figs{grid-template-columns:repeat(2,minmax(0,1fr))}.top nav .list{display:none}
.dock{display:grid;grid-template-columns:1fr 1fr;gap:8px;position:fixed;left:0;right:0;bottom:0;z-index:30;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.96);box-shadow:0 -6px 20px rgba(0,0,0,.12)}
.dock a{display:flex;justify-content:center;align-items:center;gap:6px;font-weight:800;text-decoration:none;border-radius:12px;min-height:50px}
.dock svg{width:20px;height:20px;fill:currentColor}
.dock .t{background:var(--navy);color:#fff}.dock .k{background:#fee500;color:#191919}
body{padding-bottom:76px}}
@media(max-width:480px){.bar{grid-template-columns:minmax(0,1fr)}dl{grid-template-columns:6.8em minmax(0,1fr)}.brand span{display:none}}
@media print{.top,.dock,.cta .btns,#map,.thumbs,.photo button{display:none!important}.hero{background:none;color:var(--ink)}.price{color:var(--blue)}body{padding:0}}
</style>
</head>`;

const heroMedia = (p) => {
  if (!p.images.length) return illustration(p.kind, p.floorNo, p.totalFloors);
  const first = p.images[0];
  return `<div>
  <div class="photo"><img id="mainPhoto" src="${esc(first)}" alt="${esc(p.title)} 사진 1" width="800" height="600" fetchpriority="high" />${p.images.length > 1 ? `<button type="button" id="openGallery">사진 ${p.images.length}장 크게 보기</button>` : ''}</div>
  ${p.images.length > 1 ? `<div class="thumbs" role="list">${p.images.map((src, i) => `<button type="button" role="listitem" data-i="${i}" aria-label="사진 ${i + 1}"${i === 0 ? ' aria-current="true"' : ''}><img src="${esc(src)}" alt="" loading="lazy" width="112" height="84" /></button>`).join('')}</div>` : ''}
</div>`;
};

const moneyBand = (m) => {
  if (!m) return '';
  const maxY = Math.max(m.noLoanYield, m.loanYield || 0);
  const w = (v) => `${Math.max(38, Math.round((v / maxY) * 100))}%`;
  return `
<section class="money band" aria-labelledby="money-h"><div class="wrap">
<h2 id="money-h">얼마를 넣으면 얼마가 남는지</h2>
<div class="figs">
<div><small>매매가</small><strong>${esc(m.saleShort)}</strong></div>
<div><small>보증금 / 월세</small><strong>${esc(m.depShort)} / ${esc(m.rentShort)}</strong></div>
<div><small>연 임대 수입</small><strong>${esc(m.annualShort)}</strong></div>
<div><small>${m.presaleShort ? '분양가' : '실투자금(대출 없이)'}</small><strong>${esc(m.presaleShort || m.equityShort)}</strong></div>
</div>
<div class="bars">
<div class="bar"><p>대출 없이<small>실투자 ${esc(m.equityText)}</small></p><i style="width:${w(m.noLoanYield)}">연 약 ${m.noLoanYield.toFixed(1)}%</i></div>
${m.loanYield ? `<div class="bar loan"><p>대출 60% 받으면<small>실투자 ${esc(m.loanEquityText)}</small></p><i style="width:${w(m.loanYield)}">연 약 ${m.loanYield.toFixed(1)}%</i></div>` : ''}
</div>
<p class="fine">${esc(m.note)}</p>
</div></section>`;
};

const infoRows = (rows) => rows.map(([k, v, ask]) => `<dt>${esc(k)}</dt><dd${ask ? ' class="ask"' : ''}>${esc(v)}</dd>`).join('\n');

export const renderListingPage = (p) => `${head(p)}
<body>
<header class="top"><div class="wrap">
<a class="brand" href="/"><img src="/images/hitop-mark.png" alt="" width="38" height="38" /><span>하이탑부동산</span></a>
<nav aria-label="바로가기"><a class="list" href="/listings.html">매물 목록</a><a class="call" href="tel:${TEL}">${ICON.tel}${TEL}</a></nav>
</div></header>

<main>
<section class="hero band"><div class="wrap">
<div>
<p class="loc">${esc(p.place)}${p.kindLabel ? ` · ${esc(p.kindLabel)}` : ''}</p>
<h1>${esc(p.title)}</h1>
<p class="price">${esc(p.headline)}</p>
${p.subline ? `<p class="sub">${esc(p.subline)}</p>` : ''}
${p.chips.length ? `<div class="chips">${p.chips.map((c, i) => `<span class="chip${i === 0 && p.money ? '' : ' ghost'}">${esc(c)}</span>`).join('')}</div>` : ''}
</div>
${heroMedia(p)}
</div></section>

${p.points.length ? `<section class="band" aria-labelledby="pts-h"><div class="wrap">
<h2 id="pts-h">이 매물을 보셔야 하는 이유</h2>
<ul class="pts">${p.points.map((t) => `<li>${ICON.check}<span>${esc(t)}</span></li>`).join('')}</ul>
</div></section>` : ''}
${moneyBand(p.money)}

<section class="band" aria-labelledby="info-h"><div class="wrap info">
<div>
<h2 id="info-h">매물 정보</h2>
<dl>
${infoRows(p.infoRows)}
</dl>
${p.moreLines.length ? `<ul class="more">${p.moreLines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
</div>
<aside class="place" aria-labelledby="place-h">
<p class="lbl">위치</p>
<strong id="place-h">${esc(p.place)}</strong>
<p>정확한 위치는 상담하실 때 안내해 드려요.</p>
<div id="map" data-address="${esc(p.place)}"${p.lat && p.lng ? ` data-lat="${esc(p.lat)}" data-lng="${esc(p.lng)}"` : ''} role="img" aria-label="${esc(p.place)} 주변 지도"></div>
</aside>
</div></section>

<section class="cta band" aria-labelledby="cta-h"><div class="wrap">
<h2 id="cta-h">궁금하시면 바로 연락 주세요</h2>
<p class="lead">사진에 없는 내용, 임대 조건, 대출 상담까지 하이탑부동산이 안내해 드려요.</p>
<div class="btns">
<a class="btn tel" href="tel:${TEL}">${ICON.tel}전화 상담 ${TEL}</a>
<a class="btn kakao" href="${KAKAO}" target="_blank" rel="noopener noreferrer">${ICON.kakao}카카오톡 상담</a>
<button class="btn copy" id="copyLink" type="button">${ICON.link}소개 링크 보내기</button>
</div>
<p id="msg" aria-live="polite"></p>
</div></section>
</main>

<footer class="office">
<b>하이탑부동산공인중개사사무소</b> · 대표 공인중개사 주현희 · <a href="tel:${TEL}">${TEL}</a><br />
경기도 파주시 책향기로 830, 1층<br />
중개사무소 등록번호 41480-2016-00026 · 사업자등록번호 305-48-62183<br />
매물번호 ${esc(p.id)} · 정보 확인일 ${esc(p.checkedDate)} · 가격과 조건은 바뀔 수 있으니 상담 때 다시 확인해 주세요.<br />
<a href="/listings.html">다른 매물 보기</a>
</footer>

<nav class="dock" aria-label="상담"><a class="t" href="tel:${TEL}">${ICON.tel}전화 상담</a><a class="k" href="${KAKAO}" target="_blank" rel="noopener noreferrer">${ICON.kakao}카톡 상담</a></nav>

${p.images.length > 1 ? `<dialog id="viewer" aria-label="사진 크게 보기"><img id="viewerImg" src="" alt="" /><div class="nav"><button type="button" data-step="-1">이전</button><span></span><button type="button" data-step="1">다음</button><button type="button" id="viewerClose">닫기</button></div></dialog>` : ''}

<script>
(function(){
  var photos=${JSON.stringify(p.images).replace(/</g, '\\u003c')};
  var main=document.getElementById('mainPhoto');
  var cur=0;
  var thumbs=document.querySelectorAll('.thumbs button');
  function show(i){cur=(i+photos.length)%photos.length;if(main){main.src=photos[cur];main.alt=${JSON.stringify(p.title).replace(/</g, '\\u003c')}+' 사진 '+(cur+1);}
    thumbs.forEach(function(b,k){b.setAttribute('aria-current',k===cur?'true':'false');});
    var vi=document.getElementById('viewerImg');if(vi){vi.src=photos[cur];vi.alt='사진 '+(cur+1)+' / '+photos.length;}}
  thumbs.forEach(function(b){b.addEventListener('click',function(){show(+b.dataset.i);});});
  var dlg=document.getElementById('viewer');
  var open=document.getElementById('openGallery');
  if(dlg&&open&&dlg.showModal){
    open.addEventListener('click',function(){show(cur);dlg.showModal();});
    dlg.querySelectorAll('[data-step]').forEach(function(b){b.addEventListener('click',function(){show(cur+(+b.dataset.step));});});
    document.getElementById('viewerClose').addEventListener('click',function(){dlg.close();});
    dlg.addEventListener('keydown',function(e){if(e.key==='ArrowRight')show(cur+1);if(e.key==='ArrowLeft')show(cur-1);});
  } else if(open){open.addEventListener('click',function(){window.open(photos[cur],'_blank','noopener');});}

  var msg=document.getElementById('msg');
  var url=${JSON.stringify(p.url)};
  document.getElementById('copyLink').addEventListener('click',function(){
    var data={title:${JSON.stringify(p.ogTitle).replace(/</g, '\\u003c')},text:${JSON.stringify(p.ogDescription).replace(/</g, '\\u003c')},url:url};
    if(navigator.share&&/Mobi|Android|iPhone/i.test(navigator.userAgent)){navigator.share(data).catch(function(){});return;}
    if(navigator.clipboard){navigator.clipboard.writeText(url).then(function(){msg.textContent='링크를 복사했어요. 카톡이나 문자에 붙여 넣으세요.';},function(){msg.textContent='주소창의 주소를 복사해 주세요: '+url;});}
    else{msg.textContent='주소창의 주소를 복사해 주세요: '+url;}
  });

  var mapEl=document.getElementById('map');
  function drawMap(){
    if(!(window.kakao&&kakao.maps))return;
    kakao.maps.load(function(){
      function paint(pos){
        var map=new kakao.maps.Map(mapEl,{center:pos,level:6,draggable:true});
        map.setZoomable(false);
        new kakao.maps.Circle({center:pos,radius:600,strokeWeight:2,strokeColor:'#1d4f91',strokeOpacity:.9,fillColor:'#1d4f91',fillOpacity:.15,map:map});
      }
      var lat=parseFloat(mapEl.dataset.lat),lng=parseFloat(mapEl.dataset.lng);
      var g=new kakao.maps.services.Geocoder();
      g.addressSearch(mapEl.dataset.address,function(r,s){
        if(s===kakao.maps.services.Status.OK&&r[0]){paint(new kakao.maps.LatLng(+r[0].y,+r[0].x));}
        else if(lat&&lng){paint(new kakao.maps.LatLng(lat,lng));}
        else{mapEl.style.display='none';}
      });
    });
  }
  function loadMap(){
    var s=document.createElement('script');
    s.src='https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_MAP_KEY}&libraries=services&autoload=false';
    s.onload=drawMap;s.onerror=function(){mapEl.style.display='none';};
    document.head.appendChild(s);
  }
  if(mapEl){
    if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();loadMap();}},{rootMargin:'300px'});io.observe(mapEl);}
    else loadMap();
  }
  if(window.gtag){document.querySelectorAll('a[href^="tel:"]').forEach(function(a){a.addEventListener('click',function(){gtag('event','listing_call',{listing_id:${JSON.stringify(p.id)}});});});
    document.querySelectorAll('a[href*="open.kakao.com"]').forEach(function(a){a.addEventListener('click',function(){gtag('event','listing_kakao',{listing_id:${JSON.stringify(p.id)}});});});}
})();
</script>
</body>
</html>
`;
