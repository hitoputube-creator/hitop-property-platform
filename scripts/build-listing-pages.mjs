import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const siteOrigin = process.env.SITE_ORIGIN || 'https://hitoprealty.com';
// SEO 정적 페이지는 원본 listings 테이블이 아닌 공개용 뷰만 조회한다.
// public_listings 뷰는 owner_name/owner_phone*/quick_*/privateDetailAddress/drive_links/description 등
// 비공개 필드를 뷰 정의 자체에서 제외하며, is_public=true 행만 노출한다.
const listingTable = 'public_listings';
const publicListingColumns = 'id,type,title,address,status,created_at,resource_id,is_public,display_address,category1,category2,deal_type,sale_price,deposit,monthly_rent,area_m2,area_py,floor_info,zoning,detail_description,stickers,image_urls,pin_slot,last_verified_at,data';

const todayKst = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
};

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escapeJsonLd = (value = {}) => JSON.stringify(value).replace(/<\/script/gi, '<\\/script');

const stripTags = (value = '') => String(value)
  .replace(/<[^>]*>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const truncate = (value = '', max = 155) => {
  const text = stripTags(value);
  return text.length > max ? `${text.slice(0, max - 1).trim()}...` : text;
};

const sanitizeSeoText = (value = '') => stripTags(value)
  .replace(/\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, '')
  .replace(/\b0(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4])[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, '')
  .replace(/(?:비번|비밀번호|문\s*비번|키번호)\s*[:：]?\s*[\w*#-]+/gi, '')
  .replace(/(?:주인번호|대표번호|담당자|임차인|세입자|소유자|명의|방문함|방문|전화)\s*[:：]?\s*[가-힣A-Za-z0-9().\s-]{0,24}/g, '')
  .replace(/\b\d{3,4}[-\s.]?\d{3,4}\b/g, '')
  .replace(/\s*[,，]\s*(?=,|·|$)/g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*[·,]\s*$/g, '')
  .trim();

const readSupabaseConfig = async () => {
  const source = await readFile(path.join(rootDir, 'supabase-config.js'), 'utf8');
  const url = process.env.SUPABASE_URL || source.match(/SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const anonKey = process.env.SUPABASE_ANON_KEY || source.match(/SUPABASE_ANON_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
  if (!url || !anonKey) {
    throw new Error('Supabase URL or anon key was not found.');
  }
  return { url, anonKey };
};

const asArray = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
};

const normalizeListing = (row) => {
  const data = row.data && typeof row.data === 'object' ? row.data : {};
  const imageUrls = asArray(row.image_urls ?? data.imageUrls ?? data.image_urls ?? data.imageUrl);
  return {
    ...data,
    id: row.id,
    title: row.title ?? data.title ?? '',
    address: row.display_address ?? data.displayAddress ?? data.publicAddress ?? row.address ?? data.address ?? '',
    category1: row.category1 ?? data.category1 ?? '',
    category2: row.category2 ?? data.category2 ?? '',
    dealType: row.deal_type ?? data.dealType ?? data.deal_type ?? '',
    status: row.status ?? data.status ?? '',
    description: row.detail_description ?? row.description ?? data.detailDescription ?? data.description ?? '',
    salePrice: row.sale_price ?? data.salePrice ?? data.sale_price ?? '',
    deposit: row.deposit ?? data.deposit ?? '',
    monthlyRent: row.monthly_rent ?? data.monthlyRent ?? data.monthly_rent ?? '',
    imageUrls,
    isPublic: row.is_public ?? data.is_public ?? true,
    isCompleted: row.is_completed ?? data.is_completed ?? false,
    createdAt: row.created_at ?? data.createdAt ?? data.created_at ?? '',
    updatedAt: row.updated_at ?? data.updatedAt ?? data.updated_at ?? '',
    lastVerifiedAt: row.last_verified_at ?? data.lastVerifiedAt ?? data.last_verified_at ?? '',
  };
};

const isCompletedListing = (listing) => {
  if (listing.isCompleted === true || listing.isCompleted === 'true') return true;
  const status = String(listing.status || '').replace(/\s+/g, '').toLowerCase();
  return ['done', 'sold', 'completed', '거래완료'].includes(status);
};

// ── 가격 표시: listing-detail.html / app.js(toKoreanPrice·wonToManwon)와 같은 단위 규칙 ──
//   매매가·전세보증금: 1억 이상이면 원 단위로 보고 만원 변환, 1억 미만이면 이미 만원 단위로 본다.
//   월세·임대의 보증금·월세: 1만 이상이면 원 단위로 보고 만원 변환.
const toNumber = (value) => {
  const n = Number(String(value ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const toKoreanPrice = (manwon) => {
  const n = Math.round(Number(manwon));
  if (!n || n <= 0) return '';
  const eok = Math.floor(n / 10000);
  const man = n % 10000;
  if (eok && man) return `${eok}억 ${man.toLocaleString('ko-KR')}만원`;
  if (eok) return `${eok}억원`;
  return `${n.toLocaleString('ko-KR')}만원`;
};
const bigToManwon = (value) => {
  const n = toNumber(value);
  if (!n) return 0;
  return n >= 100000000 ? Math.round(n / 10000) : n;
};
const wonToManwon = (value) => {
  const n = toNumber(value);
  if (!n) return 0;
  return n >= 10000 ? Math.round(n / 10000) : n;
};

const buildPriceRows = (listing) => {
  const rows = [];
  const deal = String(listing.dealType || '').trim();
  const isRent = deal === '월세' || deal === '임대';
  if (deal === '매매' && toNumber(listing.salePrice)) {
    rows.push(['매매가', toKoreanPrice(bigToManwon(listing.salePrice))]);
  } else if (deal === '전세' && toNumber(listing.deposit)) {
    rows.push(['전세보증금', toKoreanPrice(bigToManwon(listing.deposit))]);
  } else if (isRent) {
    const dep = wonToManwon(listing.deposit);
    const rent = wonToManwon(listing.monthlyRent);
    if (dep) rows.push(['보증금', toKoreanPrice(dep)]);
    if (rent) rows.push(['월세', toKoreanPrice(rent)]);
  } else if (toNumber(listing.salePrice)) {
    rows.push(['가격', toKoreanPrice(bigToManwon(listing.salePrice))]);
  } else if (toNumber(listing.deposit)) {
    rows.push(['보증금', toKoreanPrice(bigToManwon(listing.deposit))]);
  }
  return rows.filter(([, v]) => v);
};

// 요약 한 줄용: "매매 35억원", "보증금 2억 6,000만원 / 월세 2,600만원"
const buildPriceSummary = (listing) => {
  const rows = buildPriceRows(listing);
  if (!rows.length) return listing.dealType ? `${listing.dealType} 가격문의` : '';
  const deal = String(listing.dealType || '').trim();
  return rows.map(([label, value]) => {
    if (label === '매매가') return `매매 ${value}`;
    if (label === '전세보증금') return `전세 ${value}`;
    if (label === '가격' && deal) return `${deal} ${value}`;
    return `${label} ${value}`;
  }).join(' / ');
};

const buildTitle = (listing) => {
  const base = stripTags(listing.title || listing.address || '하이탑부동산 매물');
  return `${base} | 하이탑부동산`;
};

const buildSummary = (listing) => {
  const parts = [
    sanitizeSeoText(listing.address),
    listing.category2 || listing.category1,
    buildPriceSummary(listing),
  ].filter(Boolean);
  return parts.join(' · ');
};

const buildDescription = (listing) => {
  return truncate(buildSummary(listing), 160) || '하이탑부동산 매물 상세 정보입니다. 상담문의 031-949-8969';
};

const getListingUrl = (listing) => `${siteOrigin}/listing/${encodeURIComponent(String(listing.id))}/`;

const stripTemplateSeo = (html) => html
  .replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi, '')
  .replace(/\s*<meta\s+name=["']robots["'][^>]*>/gi, '')
  .replace(/\s*<link\s+rel=["']icon["'][^>]*>/gi, '')
  .replace(/\s*<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '')
  .replace(/\s*<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '')
  .replace(/\s*<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>/gi, '');

// 검색 노출용 대표 키워드 (app.js SEO_KEYWORD_POOLS와 같은 값)
const SEO_KEYWORD_POOLS = {
  공장창고: ['파주공장창고매매', '파주공장창고임대', '파주공장매매', '파주창고매매', '파주공장임대', '파주창고임대'],
  상가사무실: ['운정상가임대', '운정상가매매', '파주상가임대', '파주상가매매', '파주사무실임대', '운정사무실임대'],
  토지: ['파주토지매매', '파주땅매매', '파주공장부지매매', '파주창고부지매매', '파주개발부지', '파주투자토지'],
  주거용: ['운정아파트전세', '운정아파트매매', '파주아파트전세', '파주아파트매매', '운정오피스텔월세', '운정오피스텔전세'],
  건물빌딩: ['파주건물매매', '파주빌딩매매', '운정건물매매', '운정빌딩매매', '파주근린생활시설매매', '파주상가주택매매'],
};
const pickSeoPool = (listing) => {
  const c = `${listing.category1 || ''} ${listing.category2 || ''}`;
  if (/건물|빌딩/.test(c)) return /상가주택|다가구/.test(c) ? SEO_KEYWORD_POOLS.주거용 : SEO_KEYWORD_POOLS.건물빌딩;
  if (/공장|창고/.test(c)) return SEO_KEYWORD_POOLS.공장창고;
  if (/상가|사무실/.test(c)) return SEO_KEYWORD_POOLS.상가사무실;
  if (/토지/.test(c)) return SEO_KEYWORD_POOLS.토지;
  if (/주거|아파트|오피스텔|주택/.test(c)) return SEO_KEYWORD_POOLS.주거용;
  return [];
};

// 매물 소재지가 파주 밖(고양·연천 등)이면 "파주…/운정…" 키워드를 그 지역명으로 바꾼다.
// 시·군 이름이 주소에 없으면(예: "파주읍 봉암리", "축현산업단지") 파주 매물로 보고 그대로 둔다.
const extractCity = (address = '') => {
  const m = String(address).match(/([가-힣]{1,4})(?:시|군)(?=\s|$)/);
  return m ? m[1] : '';
};
const regionalizeKeywords = (pool, address) => {
  const city = extractCity(address);
  if (!city || city === '파주') return pool;
  const out = [];
  for (const kw of pool) {
    const next = kw.replace(/^(파주|운정)/, city);
    if (!out.includes(next)) out.push(next);
  }
  return out;
};

// ── 검색 로봇이 자바스크립트 없이도 읽을 수 있는 매물 상세 블록 ──
const fmtArea = (m2, py) => {
  const m = toNumber(m2);
  const p = toNumber(py) || (m ? m / 3.305785 : 0);
  if (!m && !p) return '';
  const mv = m || p * 3.305785;
  const fmt = (v) => Number(v.toFixed(2)).toLocaleString('ko-KR');
  return `${fmt(mv)}㎡ (${fmt(p)}평)`;
};

const buildAreaRows = (listing) => {
  const rows = [];
  const push = (label, m2, py) => { const v = fmtArea(m2, py); if (v) rows.push([label, v]); };
  push('토지면적', listing.areaM2, listing.areaPy);
  push('대지면적', listing.landAreaM2, listing.landAreaPy);
  push('건축면적', listing.buildingAreaM2, listing.buildingAreaPy);
  push('연면적', listing.totalFloorAreaM2, listing.totalFloorAreaPy);
  push('전용면적', listing.exclusiveAreaM2, listing.exclusiveAreaPy);
  push('공급면적', listing.supplyAreaM2, listing.supplyAreaPy);
  return rows;
};

const cleanFloor = (value = '') => {
  const v = String(value || '').trim();
  if (!v) return '';
  return /^\d+$/.test(v) ? `${v}층` : v;
};

// 매물 설명 끝에 붙는 사무소 안내 문구(상담전화·홈페이지·블로그)는 연락처 블록과 겹치므로 그 줄부터 잘라낸다.
const BOILERPLATE_START = /본\s*매물의\s*자세한\s*상담|상담\s*전화|☎|하이탑부동산입니다|홈페이지에서/;
const cutBoilerplate = (lines) => {
  const idx = lines.findIndex((line) => BOILERPLATE_START.test(line));
  return idx === -1 ? lines : lines.slice(0, idx);
};

const buildDescriptionLines = (listing) => cutBoilerplate(String(listing.description || '').split(/\r?\n/))
  .filter((line) => !/https?:\/\//i.test(line))
  .map((line) => sanitizeSeoText(line.replace(/^[\s✅❣️📍☎️•·-]+/u, '')))
  .filter((line) => line.length > 1)
  .slice(0, 20);

const buildStaticDetails = (listing) => {
  const rows = [
    ['소재지', sanitizeSeoText(listing.address)],
    ['매물종류', [listing.category1, listing.category2].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')],
    ['거래방식', listing.dealType],
    ...buildPriceRows(listing),
    ...buildAreaRows(listing),
    ['층', cleanFloor(listing.floorInfo)],
    ['용도지역', listing.zoning],
    ['사용승인일', listing.approvalDate],
    ['주차', listing.parkingCount],
  ].filter(([, v]) => v && String(v).trim());

  const lines = buildDescriptionLines(listing);
  const image = listing.imageUrls.find(Boolean);
  const alt = stripTags(listing.title || '하이탑부동산 매물');

  return [
    '<div class="static-listing-details">',
    ...(image ? [`  <img class="static-listing-photo" src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" width="640" height="420" loading="lazy" />`] : []),
    '  <h2>매물 정보</h2>',
    '  <dl class="static-listing-spec">',
    ...rows.map(([k, v]) => `    <div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`),
    '  </dl>',
    ...(lines.length ? [
      '  <h2>매물 설명</h2>',
      '  <ul class="static-listing-desc">',
      ...lines.map((line) => `    <li>${escapeHtml(line)}</li>`),
      '  </ul>',
    ] : []),
    '  <p class="static-listing-contact">상담 문의: 하이탑부동산공인중개사사무소 031-949-8969 (경기도 파주시 책향기로 830, 1층)</p>',
    '</div>',
  ].join('\n        ');
};

const injectStaticMetadata = (template, listing) => {
  const title = buildTitle(listing);
  const description = buildDescription(listing);
  const summary = buildSummary(listing);
  const image = listing.imageUrls.find(Boolean) || `${siteOrigin}/images/hitoplogo.png`;
  const url = getListingUrl(listing);
  const seoPool = regionalizeKeywords(pickSeoPool(listing), listing.address);
  const keywords = [sanitizeSeoText(listing.address), listing.category1, listing.category2, listing.dealType, ...seoPool, '하이탑부동산']
    .filter(Boolean)
    .join(', ');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url,
    image,
    isPartOf: {
      '@type': 'WebSite',
      name: '하이탑부동산',
      url: siteOrigin,
    },
    provider: {
      '@type': 'RealEstateAgent',
      name: '하이탑부동산공인중개사사무소',
      telephone: '031-949-8969',
      address: '경기도 파주시 책향기로 830, 1층',
    },
  };
  const seoBlock = [
    '<base href="/" />',
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    '<meta name="robots" content="index,follow" />',
    '<link rel="icon" href="/favicon.ico" sizes="any" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="하이탑부동산" />',
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    `<script type="application/ld+json">${escapeJsonLd(jsonLd)}</script>`,
  ].join('\n    ');

  let html = stripTemplateSeo(template)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeHtml(description)}" />`)
    .replace(/<meta name="keywords" content="[^"]*"\s*\/?>/i, `<meta name="keywords" content="${escapeHtml(keywords)}" />`);

  html = html.replace(
    /(<meta name="viewport" content="[^"]*"\s*\/?>)/i,
    `$1\n    ${seoBlock}`
  );
  html = html.replace(
    '<script src="app.js',
    `<script>window.HITOP_STATIC_LISTING_ID = ${JSON.stringify(String(listing.id))};</script>\n    <script src="app.js`
  );
  html = html.replace(
    /<h1 class="modal-title" id="modalTitle"><\/h1>/,
    '<h2 class="modal-title" id="modalTitle"></h2>'
  );
  html = html.replace('data-static-title=""', `data-static-title="${escapeHtml(title)}"`);
  html = html.replace('data-static-summary=""', `data-static-summary="${escapeHtml(summary || description)}"`);
  html = html.replace('<!-- STATIC_LISTING_SEO_CONTENT -->', [
    '<section class="static-listing-seo" aria-label="매물 요약">',
    `  <h1>${escapeHtml(stripTags(listing.title || '하이탑부동산 매물'))}</h1>`,
    `  <p>${escapeHtml(summary || description)}</p>`,
    ...(seoPool.length ? [`  <p class="static-listing-keywords">관련 키워드: ${seoPool.map(k => '#' + escapeHtml(k)).join(' ')}</p>`] : []),
    `  ${buildStaticDetails(listing)}`,
    '</section>',
  ].join('\n      '));
  return html;
};

const buildSitemap = (listings) => {
  const staticPages = [
    '/',
    '/listings.html',
    '/factory-warehouse.html',
    '/commercial-office.html',
    '/land.html',
    '/residential.html',
    '/building.html',
    '/info.html',
    '/forms.html',
    '/calculator.html',
    '/unj3-land-map.html',
  ];

  const urls = [
    ...staticPages.map((loc) => ({
      loc: `${siteOrigin}${loc}`,
      lastmod: todayKst(),
      priority: loc === '/' ? '1.0' : '0.8',
      changefreq: loc === '/' || loc === '/listings.html' ? 'daily' : 'weekly',
    })),
    ...listings.map((listing) => ({
      loc: getListingUrl(listing),
      lastmod: String(listing.updatedAt || listing.lastVerifiedAt || listing.createdAt || todayKst()).slice(0, 10),
      priority: '0.7',
      changefreq: 'weekly',
    })),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((item) => `  <url>\n` +
      `    <loc>${escapeHtml(item.loc)}</loc>\n` +
      `    <lastmod>${escapeHtml(item.lastmod)}</lastmod>\n` +
      `    <changefreq>${item.changefreq}</changefreq>\n` +
      `    <priority>${item.priority}</priority>\n` +
      `  </url>`).join('\n') +
    `\n</urlset>\n`;
};

const fetchListings = async () => {
  // 로컬 점검용: LISTINGS_FIXTURE=파일경로 를 주면 Supabase 대신 그 JSON(공개 뷰 행 배열)을 쓴다.
  if (process.env.LISTINGS_FIXTURE) {
    return JSON.parse(await readFile(process.env.LISTINGS_FIXTURE, 'utf8')).map(normalizeListing);
  }
  const { url, anonKey } = await readSupabaseConfig();
  const endpoint = new URL(`/rest/v1/${listingTable}`, url);
  endpoint.searchParams.set('select', publicListingColumns);
  endpoint.searchParams.set('order', 'created_at.desc');

  const res = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Supabase listings fetch failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()).map(normalizeListing);
};

const main = async () => {
  const template = await readFile(path.join(rootDir, 'listing-detail.html'), 'utf8');
  const allListings = await fetchListings();
  const activeListings = allListings.filter((listing) => !isCompletedListing(listing));
  const completedCount = allListings.length - activeListings.length;

  const listingDir = path.join(rootDir, 'listing');
  await rm(listingDir, { recursive: true, force: true });

  for (const listing of activeListings) {
    const pageDir = path.join(listingDir, encodeURIComponent(String(listing.id)));
    await mkdir(pageDir, { recursive: true });
    await writeFile(path.join(pageDir, 'index.html'), injectStaticMetadata(template, listing), 'utf8');
  }

  await writeFile(path.join(rootDir, 'sitemap.xml'), buildSitemap(activeListings), 'utf8');

  console.log(`[listing-build] generated ${activeListings.length} listing pages`);
  console.log(`[listing-build] excluded ${completedCount} completed listings from static pages and sitemap`);
};

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
