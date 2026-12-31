import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderListingPage } from './listing-page-template.mjs';
import { renderOgImage } from './listing-og-image.mjs';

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
    // 시행부지는 매물관리 내부 구분 — 손님용 페이지·공유 이미지에는 '토지'로 표시한다
    category2: (row.category2 ?? data.category2 ?? '').replace(/^시행부지$/, '토지'),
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

// ── 매물 소개 페이지에 들어갈 값 계산 ──
const shortMoney = (manwon) => toKoreanPrice(manwon).replace(/원$/, '');
const pct = (v) => Math.round(v * 10) / 10;

const firstNumber = (value = '') => {
  const m = String(value || '').match(/(\d+)\s*층/) || String(value || '').match(/^\s*(\d+)\s*$/);
  return m ? Number(m[1]) : 0;
};

const withUnit = (value, unit) => {
  const v = String(value ?? '').trim();
  if (!v) return '';
  return /^\d+(\.\d+)?$/.test(v) ? `${v}${unit}` : v;
};

const kindKey = (listing) => {
  const c = `${listing.category1 || ''} ${listing.category2 || ''}`;
  if (/토지/.test(c)) return 'land';
  if (/공장|창고/.test(c)) return 'factory';
  return 'building';
};

const buildMoney = (listing) => {
  const deal = String(listing.dealType || '').trim();
  if (deal !== '매매') return null;
  const sale = bigToManwon(listing.salePrice);
  const dep = wonToManwon(listing.deposit);
  const rent = wonToManwon(listing.monthlyRent);
  if (!sale || !rent) return null;
  const annual = rent * 12;
  const equity = sale - dep;
  if (equity <= 0) return null;
  const loan = Math.round(sale * 0.6);
  const interest = Math.round(loan * 0.045);
  const loanEquity = equity - loan;
  const presale = bigToManwon(listing.presalePrice);
  return {
    sale, dep, rent, annual, equity, loan, interest, presale,
    noLoanYield: pct((annual / equity) * 100),
    loanYield: loanEquity > 0 ? pct(((annual - interest) / loanEquity) * 100) : 0,
    saleShort: shortMoney(sale),
    depShort: dep ? shortMoney(dep) : '없음',
    rentShort: shortMoney(rent),
    annualShort: shortMoney(annual),
    presaleShort: presale && presale !== sale ? shortMoney(presale) : '',
    equityShort: shortMoney(equity),
    equityText: toKoreanPrice(equity),
    loanEquityText: loanEquity > 0 ? toKoreanPrice(loanEquity) : '',
    note: `대출은 매매가의 60%(${toKoreanPrice(loan)}), 금리 연 4.5%(이자 연 ${toKoreanPrice(interest)})로 계산했어요. `
      + '취득세 같은 한 번 드는 비용과 부가세는 수익률에서 뺐어요. 대출 조건은 은행 심사에 따라 달라져요.',
  };
};

const buildPageModel = (listing) => {
  const deal = String(listing.dealType || '').trim();
  const place = sanitizeSeoText(listing.address) || '파주시';
  const kindLabel = listing.category2 || listing.category1 || '';
  const title = stripTags(listing.title || `${place} ${kindLabel}`.trim() || '하이탑부동산 매물');
  const sale = bigToManwon(listing.salePrice);
  const isRent = deal === '월세' || deal === '임대';
  const dep = isRent ? wonToManwon(listing.deposit) : (deal === '전세' ? bigToManwon(listing.deposit) : wonToManwon(listing.deposit));
  const rent = wonToManwon(listing.monthlyRent);
  const premium = wonToManwon(listing.premium);
  const presale = bigToManwon(listing.presalePrice);
  const descText = String(listing.description || '');
  const vatSeparate = /부가세\s*별도|VAT\s*별도/i.test(descText);

  let headline = '';
  let subline = '';
  if (deal === '매매' && sale) {
    headline = `매매 ${toKoreanPrice(sale)}`;
    if (dep || rent) subline = `보증금 ${dep ? toKoreanPrice(dep) : '없음'} / 월세 ${rent ? toKoreanPrice(rent) : '없음'} 임차 중`;
  } else if (deal === '전세' && dep) {
    headline = `전세 ${toKoreanPrice(dep)}`;
  } else if (isRent && (dep || rent)) {
    headline = `보증금 ${dep ? toKoreanPrice(dep) : '없음'} / 월세 ${rent ? toKoreanPrice(rent) : '협의'}`;
  } else if (sale) {
    headline = `${deal || '가격'} ${toKoreanPrice(sale)}`;
  } else {
    headline = '가격은 상담 때 안내해 드려요';
  }
  const subParts = [subline, premium ? `권리금 ${toKoreanPrice(premium)}` : '', vatSeparate ? '부가세 별도' : ''].filter(Boolean);
  subline = subParts.join(' · ');

  const money = buildMoney(listing);
  const stickers = asArray(listing.stickers).map((s) => String(s).trim()).filter(Boolean);
  const chips = [
    ...(money ? [`대출 없이 연 수익률 약 ${money.noLoanYield.toFixed(1)}%`] : []),
    ...stickers,
  ].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);

  const floorText = cleanFloor(listing.floorInfo);
  const floorNo = kindKey(listing) === 'building' ? firstNumber(listing.floorInfo) : 0;
  const totalFloors = Number(String(listing.floorInfo || '').match(/지상\s*(\d+)\s*층/)?.[1] || 0);
  const lines = buildDescriptionLines(listing).filter((l) => !/부가세\s*별도/.test(l) || l.length > 8);
  const facts = [];
  const exPy = toNumber(listing.exclusiveAreaPy);
  const landPy = toNumber(listing.areaPy) || toNumber(listing.landAreaPy);
  const totalPy = toNumber(listing.totalFloorAreaPy);
  if (exPy) facts.push(`전용면적 ${Number(exPy.toFixed(2)).toLocaleString('ko-KR')}평`);
  if (landPy) facts.push(`토지면적 ${Number(landPy.toFixed(1)).toLocaleString('ko-KR')}평`);
  if (totalPy) facts.push(`연면적 ${Number(totalPy.toFixed(1)).toLocaleString('ko-KR')}평`);
  if (floorText) facts.push(`${floorText} 매물`);
  if (listing.zoning) facts.push(String(listing.zoning));
  if (listing.parkingCount) facts.push(`주차 ${withUnit(listing.parkingCount, '대')}`);
  const points = [...lines.slice(0, 3)];
  for (const f of facts) {
    if (points.length >= 3) break;
    if (!points.some((p) => p.includes(f.replace(/\s.*$/, '')))) points.push(f);
  }
  const moreLines = lines.slice(3);

  const ASK = '상담 때 안내';
  const isLand = kindKey(listing) === 'land';
  const kinds = [listing.category1, listing.category2].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  const rows = [
    ['소재지', place],
    ['종류', kinds],
    ['거래 형태', deal],
  ];
  if (deal === '매매' && sale) rows.push(['매매가', `${toKoreanPrice(sale)}${vatSeparate ? ' (부가세 별도)' : ''}`]);
  else rows.push(...buildPriceRows(listing));
  if (deal === '매매' && (dep || rent)) rows.push(['임대 현황', `보증금 ${dep ? toKoreanPrice(dep) : '없음'} / 월세 ${rent ? toKoreanPrice(rent) : '없음'}`]);
  // 임대 매물에는 원 분양가를 공개하지 않는다
  if (deal === '매매' && presale && presale !== sale) rows.push(['분양가', toKoreanPrice(presale)]);
  if (premium) rows.push(['권리금', toKoreanPrice(premium)]);
  rows.push(...buildAreaRows(listing));
  if (isLand && listing.landCategory) rows.push(['지목', String(listing.landCategory)]);
  if (!isLand) rows.push(['해당 층', floorText || ASK, !floorText]);
  if (!isLand && listing.totalFloors) rows.push(['총 층수', String(listing.totalFloors)]);
  if (listing.zoning) rows.push(['용도지역', String(listing.zoning)]);
  if (!isLand) {
    const isHome = /주거|주택|아파트|오피스텔/.test(kinds);
    if (listing.direction) rows.push(['방향', `${listing.direction} (${isHome ? '거실·안방' : '주된 출입구'} 기준)`]);
    if (listing.moveInDate) rows.push(['입주가능일', String(listing.moveInDate)]);
    if (listing.roomCount) rows.push(['방 수', String(listing.roomCount)]);
    if (listing.bathroomCount) rows.push(['욕실·화장실 수', String(listing.bathroomCount)]);
    rows.push(['사용승인일', listing.approvalDate || ASK, !listing.approvalDate]);
    rows.push(['주차', withUnit(listing.parkingCount, '대') || ASK, !listing.parkingCount]);
    rows.push(['관리비', withUnit(listing.managementFee, '원') || ASK, !listing.managementFee]);
  }
  const checkedDate = String(listing.lastVerifiedAt || '').slice(0, 10) || todayKst();
  rows.push(['정보 기준일', checkedDate]);

  const url = getListingUrl(listing);
  const seoPool = regionalizeKeywords(pickSeoPool(listing), place);
  const keywords = [place, listing.category1, listing.category2, deal, ...seoPool, '하이탑부동산'].filter(Boolean).join(', ');
  const description = truncate([place, kindLabel, headline, subline, ...points].filter(Boolean).join(' · '), 160);
  const ogTitle = `${title} · ${headline}`;
  const ogDescription = truncate([place, kindLabel, subline || chips[0] || '', '상담 031-949-8969'].filter(Boolean).join(' · '), 110);

  return {
    id: String(listing.id),
    url,
    title,
    place,
    kindLabel,
    kind: kindKey(listing),
    floorNo,
    totalFloors: totalFloors >= floorNo ? totalFloors : 0,
    headline,
    subline,
    chips,
    points,
    moreLines,
    money,
    infoRows: rows.filter(([, v]) => v && String(v).trim()),
    images: listing.imageUrls.filter((u) => /^https:\/\//.test(String(u))).slice(0, 20),
    lat: listing.lat ?? '',
    lng: listing.lng ?? '',
    checkedDate,
    pageTitle: `${title} · ${headline} | 하이탑부동산`,
    description: description || '하이탑부동산 매물 상세 정보입니다. 상담문의 031-949-8969',
    ogTitle,
    ogDescription,
    keywords,
  };
};

const buildJsonLd = (model, image) => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: model.pageTitle,
  description: model.description,
  url: model.url,
  image,
  isPartOf: { '@type': 'WebSite', name: '하이탑부동산', url: siteOrigin },
  provider: {
    '@type': 'RealEstateAgent',
    name: '하이탑부동산공인중개사사무소',
    telephone: '031-949-8969',
    address: '경기도 파주시 책향기로 830, 1층',
  },
});

const buildSitemap = (listings, parkPages = []) => {
  const staticPages = [
    '/',
    '/listings.html',
    '/factory-warehouse.html',
    '/commercial-office.html',
    '/land.html',
    '/residential.html',
    '/building.html',
    '/info.html',
    '/library.html',
    '/maps.html',
    '/factory-map.html',
    '/guides.html',
    '/forms.html',
    '/calculator.html',
    '/unj3-land-map.html',
    '/guide/paju-industrial-park-by-industry.html',
    '/guide/new-shop-check.html',
    '/guide/shop-lease-check.html',
    ...parkPages, // build-park-pages.mjs가 만든 산업단지 페이지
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
  const allListings = await fetchListings();
  const activeListings = allListings.filter((listing) => !isCompletedListing(listing));
  const completedCount = allListings.length - activeListings.length;

  const listingDir = path.join(rootDir, 'listing');
  await rm(listingDir, { recursive: true, force: true });

  let ogCount = 0;
  for (const listing of activeListings) {
    const pageDir = path.join(listingDir, encodeURIComponent(String(listing.id)));
    await mkdir(pageDir, { recursive: true });
    const model = buildPageModel(listing);

    let ogImage = model.images[0] || `${siteOrigin}/images/hitop-og.jpg`;
    let ogImageGenerated = false;
    try {
      const og = await renderOgImage({
        listing,
        place: model.place,
        headline: model.headline,
        subline: model.subline,
        badge: model.money ? model.chips[0] : '',
        floorNo: model.floorNo,
        totalFloors: model.totalFloors,
        rootDir,
      });
      if (og) {
        const name = `og.${og.ext}`;
        await writeFile(path.join(pageDir, name), og.buffer);
        const v = createHash('sha1').update(og.buffer).digest('hex').slice(0, 10);
        ogImage = `${model.url}${name}?v=${v}`;
        ogImageGenerated = true;
        ogCount += 1;
      }
    } catch (err) {
      console.warn(`[listing-build] ${listing.id} 미리보기 이미지 실패: ${err.message}`);
    }

    const html = renderListingPage({ ...model, ogImage, ogImageGenerated, jsonLd: buildJsonLd(model, ogImage) });
    await writeFile(path.join(pageDir, 'index.html'), html, 'utf8');
  }

  const parkPages = JSON.parse(await readFile(path.join(rootDir, 'park', 'urls.json'), 'utf8').catch(() => '["/industrial-parks.html"]'));
  await writeFile(path.join(rootDir, 'sitemap.xml'), buildSitemap(activeListings, parkPages), 'utf8');

  console.log(`[listing-build] generated ${activeListings.length} listing pages (${ogCount} share images)`);
  console.log(`[listing-build] excluded ${completedCount} completed listings from static pages and sitemap`);
};

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
