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

/* Information card, generated locally from public-only listing data. No property photo is fabricated. */
function hitopInfoCardSvg(source={}) {
  const d=source.data&&typeof source.data==='object'?source.data:source;
  const pick=(...keys)=>{for(const k of keys){const v=source[k]??d[k];if(v!==undefined&&v!==null&&String(v).trim()!=='')return v;}return '';};
  const safe=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/<[^>]*>/g,'').replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g,'').replace(/\s+/g,' ').trim();
  const xml=v=>safe(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const short=(v,n)=>{v=safe(v);return [...v].length>n?[...v].slice(0,n-1).join('')+'…':v;};
  const cat=safe(pick('category2','category1','propertyType','type'))||'부동산';
  const labels={'공장창고':'공장·창고','상가사무실':'상가·사무실','건물빌딩':'건물·빌딩','단독전원주택':'단독·전원주택','주거용':'주거용','etc':'부동산'};
  const kind=labels[cat]||short(cat,12);
  const deal=safe(pick('deal_type','dealType'));
  const dealLabel=['매매','전세','월세','임대','분양'].includes(deal)?deal:'';
  const address=safe(pick('publicAddress','display_address','displayAddress','address'));
  // render only named administrative areas; never show a street, lot, building or unit number
  const parts=address.match(/[가-힣]+(?:시|군|구|읍|면|동|리)(?=\s|$)/g)||[];
  const region=parts.slice(0,3).join(' ')||'지역 상담 문의';
  let title=safe(pick('title'))||[region,kind,dealLabel].filter(Boolean).join(' ');
  title=short(title,28);const chars=[...title],lines=chars.length>14?[chars.slice(0,14).join(''),chars.slice(14).join('')]:[title];
  const num=v=>{const s=String(v??'').replace(/[,\s]/g,'');if(!/^\d+(?:\.\d+)?$/.test(s))return null;const x=Number(s);return Number.isFinite(x)&&x>=0?x:null;};
  const won=(v,large=false)=>{const x=num(v);if(x===null||x===0||(large&&x<100000000))return '문의';let m=x/10000;if(!Number.isInteger(m))return '문의';const e=Math.floor(m/10000),r=m%10000;return e?e+'억'+(r?' '+r.toLocaleString('ko-KR')+'만':'') : m.toLocaleString('ko-KR')+'만';};
  let amounts=[];
  if(deal==='월세'||deal==='임대')amounts=[['보증금',won(pick('deposit'))],['월세',won(pick('monthly_rent','monthlyRent'))]];
  else if(deal==='매매')amounts=[['매매가',won(pick('sale_price','salePrice'),true)]];
  else if(deal==='전세')amounts=[['전세가',won(pick('deposit'),true)]];
  else if(deal==='분양')amounts=[['분양가',won(pick('presalePrice','sale_price','salePrice'),true)]];
  else amounts=[['거래조건','상담 문의']];
  const akeys=/토지|택지/.test(kind)?[['대지면적','landAreaPy','landAreaM2'],['면적','area_py','area_m2']]:/공장|창고|건물|다가구|상가주택|단독|전원/.test(kind)?[['연면적','totalFloorAreaPy','totalFloorAreaM2'],['건축면적','buildingAreaPy','buildingAreaM2'],['대지면적','landAreaPy','landAreaM2']]:[['전용면적','exclusiveAreaPy','exclusiveAreaM2'],['면적','area_py','area_m2']];
  let area='면적 상담 문의';for(const [label,py,m2] of akeys){let x=num(pick(py,py==='area_py'?'areaPy':py)),y=num(pick(m2,m2==='area_m2'?'areaM2':m2));if(x>0){area=label+' '+x.toLocaleString('ko-KR',{maximumFractionDigits:2})+'평';break;}if(y>0){area=label+' '+y.toLocaleString('ko-KR',{maximumFractionDigits:2})+'㎡';break;}}
  const categoryGraphic=/공장|창고/.test(kind)?'industrial':/토지|택지|임야/.test(kind)?'land':/사무실|업무|지식산업/.test(kind)?'office':/상가|점포|근린/.test(kind)&&!/상가주택/.test(kind)?'storefront':/아파트|오피스텔|연립|다세대/.test(kind)?'apartment':/단독|전원|다가구|타운하우스|주택/.test(kind)?'house':/건물|빌딩/.test(kind)?'building':'generic';
  const palette={industrial:['#7ccebb','#1c4d60'],land:['#b6d493','#304e57'],office:['#96c7e8','#294866'],storefront:['#f3b66b','#4b4055'],apartment:['#a5b9ed','#334967'],house:['#e7b69f','#503f55'],building:['#b5c7d9','#354b60'],generic:['#f3b66b','#334967']};
  const [accent,secondary]=palette[categoryGraphic];
  // Abstract icon motifs only. Never depict an actual property, its exact boundary or its layout.
  const motifs={
    storefront:'<path d="M34 117h246v128H34z" fill="currentColor" opacity=".2"/><path d="M24 116h266l-24-55H48z" fill="currentColor" opacity=".33"/><path d="M24 116h266l-24-55H48zM24 116c0 20 34 24 44 0 0 20 34 24 44 0 0 20 34 24 44 0 0 20 34 24 44 0 0 20 34 24 44 0 0 20 34 24 46 0M34 138v107h246V138M60 155h106v65H60zM190 154h61v91h-61zM113 155v65M60 185h106M225 196h11M16 247h284"/><path d="M40 54h234" opacity=".4"/>',
    office:'<rect x="79" y="26" width="154" height="226" rx="4" fill="currentColor" opacity=".17"/><path d="M79 252V26h154v226M63 252h188M99 47h114v28H99zM99 91h114v28H99zM99 135h114v28H99zM99 179h114v28H99zM138 222h36v30M136 47v28m42-28v28m-42 16v28m42-28v28m-42 16v28m42-28v28m-42 16v28m42-28v28M110 26V11h92v15"/><path d="M249 93v159h40V93zM257 111h24m-24 24h24m-24 24h24m-24 24h24m-24 24h24" opacity=".56"/>',
    industrial:'<path d="M18 151l70-48v48l70-48v48l70-48v48h67v105H18z" fill="currentColor" opacity=".2"/><path d="M18 151l70-48v48l70-48v48l70-48v48h67v105H18zM252 151V60h24v91M46 177h96v79H46zM46 194h96m-96 18h96m-96 18h96M166 178h38v34h-38zM218 178h47v34h-47zM15 256h290"/><path d="M252 46h24M264 26v12" opacity=".45"/>',
    land:'<path d="M15 215L91 63l207 31-38 140-168 18z" fill="currentColor" opacity=".12"/><path d="M15 215L91 63l207 31-38 140-168 18zM81 82l36 151m-91-41 245 24M131 70l-6 164m80-152-22 151M51 137l234 28" stroke-dasharray="8 8"/><path d="M19 268c48-22 58-12 100-2s92 7 181-12M16 280c48-22 58-12 100-2s92 7 181-12M43 44c48-30 95-16 140-10s67-1 108-12" opacity=".55"/><circle cx="157" cy="153" r="18"/><path d="M157 124v58m-29-29h58" opacity=".7"/>',
    apartment:'<path d="M24 250V82h89v168M128 250V39h92v211M235 250V101h65v149" fill="currentColor" opacity=".13"/><path d="M24 250V82h89v168M128 250V39h92v211M235 250V101h65v149M12 250h300M40 104h20v26H40zm33 0h20v26H73zm-33 42h20v26H40zm33 0h20v26H73zm-33 42h20v26H40zm33 0h20v26H73zm71-127h23v27h-23zm36 0h23v27h-23zm-36 43h23v27h-23zm36 0h23v27h-23zm-36 43h23v27h-23zm36 0h23v27h-23zm-36 43h23v27h-23zm36 0h23v27h-23zM248 121h13v27h-13zm22 0h13v27h-13zm-22 43h13v27h-13zm22 0h13v27h-13zM160 39V22h26v17"/>',
    house:'<path d="M48 144l113-91 113 91v110H48z" fill="currentColor" opacity=".18"/><path d="M23 150l138-111 138 111M48 144v110h226V144M78 161h64v53H78zm106 3h59v90h-59zM110 161v53M78 188h64M225 209h7M199 71V43h42v57M17 254h289"/><circle cx="35" cy="220" r="13" opacity=".5"/><circle cx="291" cy="222" r="13" opacity=".5"/>',
    building:'<path d="M45 252V86h70V46h82v47h69v159z" fill="currentColor" opacity=".17"/><path d="M45 252V86h70V46h82v47h69v159zM25 252h261M63 106h34v29H63zm0 43h34v29H63zm0 43h34v29H63zm71-126h45v29h-45zm0 43h45v29h-45zm0 43h45v29h-45zm0 43h45v29h-45zm80-82h34v29h-34zm0 43h34v29h-34zm0 43h34v29h-34zM139 224h33v28"/><path d="M115 46V32h82v14" opacity=".55"/>',
    generic:'<rect x="35" y="59" width="118" height="121" rx="18" fill="currentColor" opacity=".15"/><rect x="167" y="90" width="114" height="160" rx="18" fill="currentColor" opacity=".15"/><path d="M35 59h118v121H35zM167 90h114v160H167zM52 80h84v25H52zm0 42h84v25H52zm132-12h80v25h-80zm0 42h80v25h-80zm0 42h80v25h-80z"/>'
  };
  const artwork='<g data-card-kind="'+categoryGraphic+'" transform="translate(750 179) scale(.92)" color="'+accent+'" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" opacity=".36">'+motifs[categoryGraphic]+'</g>';
  const backdrop='<defs><linearGradient id="hitopcardbg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#142f4c"/><stop offset="1" stop-color="'+secondary+'"/></linearGradient></defs><rect width="1080" height="1080" fill="url(#hitopcardbg)"/><circle cx="1034" cy="83" r="236" fill="none" stroke="'+accent+'" stroke-width="42" opacity=".065"/><circle cx="1034" cy="83" r="172" fill="none" stroke="'+accent+'" stroke-width="2" opacity=".18"/><path d="M745 97h265m-265 16h265m-265 16h265" stroke="'+accent+'" opacity=".13" stroke-width="2" stroke-dasharray="3 12"/>'+artwork+'<rect x="0" y="180" width="730" height="284" fill="#142f4c" opacity=".18"/>';
  const titleText=lines.map((line,i)=>'<text x="76" y="'+(310+i*92)+'" fill="#ffffff" font-size="64" font-weight="800" paint-order="stroke" stroke="#142f4c" stroke-width="3">'+xml(line)+'</text>').join('');
  const w=amounts.length===2?446:920;
  const amountsSvg=amounts.map(([label,value],i)=>{let x=76+i*(w+28);return '<rect x="'+x+'" y="488" width="'+w+'" height="174" rx="24" fill="#ffffff"/><text x="'+(x+w/2)+'" y="546" fill="#557083" font-size="35" text-anchor="middle">'+xml(label)+'</text><text x="'+(x+w/2)+'" y="614" text-anchor="middle" fill="#173a5b" font-size="'+(value.length>11?43:58)+'" font-weight="800">'+xml(short(value,16))+'</text>';}).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" role="img" aria-label="매물 정보 카드, 실제 현장 사진 아님">'+backdrop+'<g font-family="Pretendard,Noto Sans KR,Arial,sans-serif"><text x="76" y="84" font-size="31" font-weight="700" fill="'+accent+'">하이탑부동산 매물 정보 카드</text><rect x="76" y="114" width="650" height="60" rx="30" fill="#ffffff" opacity=".12"/><text x="102" y="154" font-size="29" fill="#ffffff">'+xml(short(region+' · '+kind+(dealLabel?' '+dealLabel:''),25))+'</text>'+titleText+'<text x="76" y="438" fill="'+accent+'" font-size="35" font-weight="700">현장 사진 준비 중 · 실제 사진 아님</text>'+amountsSvg+'<rect x="76" y="708" width="920" height="88" rx="19" fill="#ffffff" opacity=".12"/><text x="112" y="764" fill="#ffffff" font-size="42" font-weight="700">'+xml(short(area,25))+'</text><text x="76" y="856" fill="#c9d6e0" font-size="30">등록된 공개 조건 기준 · 계약 전 확인</text><rect x="0" y="930" width="1080" height="150" fill="#102b46"/><text x="540" y="1009" font-size="44" font-weight="700" fill="#ffffff" text-anchor="middle">하이탑부동산 031-949-8969</text></g></svg>';
}
function hitopInfoCardUrl(source={}) {
  try{return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(hitopInfoCardSvg(source)).replace(/'/g,'%27');}
  catch(_){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#173a5b"/><text x="540" y="510" fill="white" font-size="48" text-anchor="middle">현장 사진 준비 중</text><text x="540" y="600" fill="white" font-size="36" text-anchor="middle">하이탑부동산 031-949-8969</text></svg>');}
}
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
    infoCardSvg: hitopInfoCardSvg(listing).replace('<svg ', '<svg class="art" '),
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

const canonicalStaticPaths = async (paths) => {
  const valid=[];
  for(const loc of [...new Set(paths)]){
    if(typeof loc!=='string'||!loc.startsWith('/')||loc.startsWith('//')||/[?#]|\.\./.test(loc))continue;
    const rel=loc==='/'?'index.html':loc.replace(/^\//,'').replace(/\/$/,'/index.html');
    let html;try{html=await readFile(path.join(rootDir,rel),'utf8');}catch{continue;}
    const robots=html.match(/<meta\b[^>]*name=["']robots["'][^>]*content=["']([^"']+)["']/i)?.[1]||'';
    if(/\bnoindex\b/i.test(robots)||/<meta\b[^>]*http-equiv=["']refresh["']/i.test(html))continue;
    const canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
    if(canonical){try{const u=new URL(canonical,siteOrigin),expected=new URL(loc,siteOrigin);if(u.origin!==expected.origin||u.pathname!==expected.pathname||u.search||u.hash)continue;}catch{continue;}}
    valid.push(loc);
  }
  return valid;
};
const buildSitemap = async (listings, parkPages = []) => {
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
    '/guides.html',
    '/forms.html',
    '/calculator.html',
    '/unj3-land-map.html',
    '/unj3-land-info.html',
    '/maps.html',
    '/industrial-parks.html',
    '/factory-map.html',
    '/gimpo-factory-map.html',
    '/guide/paju-industrial-park-by-industry.html',
    '/guide/new-shop-check.html',
    '/guide/shop-lease-check.html',
    ...parkPages, // build-park-pages.mjs가 만든 산업단지 페이지
  ];

  const urls = [
    ...(await canonicalStaticPaths(staticPages)).map((loc) => ({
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

const staticLinkPages=[
  ['index.html',null,8],['listings.html',null,Infinity],['factory-warehouse.html','공장창고',Infinity],
  ['commercial-office.html','상가사무실',Infinity],['land.html','토지',Infinity],
  ['residential.html','주거용',Infinity],['building.html','건물빌딩',Infinity]
];
const listingGroup=l=>{
  const c=String(l.category1||''),sub=String(l.category2||'');
  if(/상가주택|다가구|단독|전원|타운하우스/.test(sub)||c==='단독전원주택')return '주거용';
  return c;
};
const staticListingLinksHtml=(listings,group,max=Infinity)=>{
  const entries=listings.filter(l=>l.isPublic===true&&!isCompletedListing(l)&&(!group||listingGroup(l)===group)&&l.id).slice(0,max);
  if(!entries.length)return '<p>현재 공개된 소개 링크가 없습니다. 위 검색 또는 전화 상담을 이용해 주세요.</p>';
  return '<p>게시된 소개 페이지입니다. 현재 거래 조건과 가능 여부는 상세에서 확인해 주세요.</p><ul>'+entries.map(l=>{
    const title=sanitizeSeoText(l.title)||sanitizeSeoText([l.address,l.category2,l.dealType].filter(Boolean).join(' '))||'공개 매물 상세';
    const meta=[sanitizeSeoText(l.address),sanitizeSeoText(l.category2),sanitizeSeoText(l.dealType)].filter(Boolean).join(' · ');
    return '<li><a href="/listing/'+encodeURIComponent(String(l.id))+'/">'+escapeHtml(title)+'</a>'+(meta?'<small>'+escapeHtml(meta)+'</small>':'')+'</li>';
  }).join('')+'</ul>';
};
const updateStaticListingLinks=async(listings)=>{
  for(const [file,group,max] of staticLinkPages){
    const destination=path.join(rootDir,file),before=await readFile(destination,'utf8');
    const generated=staticListingLinksHtml(listings,group,max);
    const marker=/<!-- SEO_PUBLIC_LINKS_START -->[\s\S]*?<!-- SEO_PUBLIC_LINKS_END -->/;
    if(!marker.test(before))throw new Error('SEO public links marker missing: '+file);
    const after=before.replace(marker,'<!-- SEO_PUBLIC_LINKS_START -->\n'+generated+'\n<!-- SEO_PUBLIC_LINKS_END -->');
    if(after!==before)await writeFile(destination,after,'utf8');
  }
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
  await writeFile(path.join(rootDir, 'sitemap.xml'), await buildSitemap(activeListings, parkPages), 'utf8');
  await updateStaticListingLinks(activeListings);

  console.log(`[listing-build] generated ${activeListings.length} listing pages (${ogCount} share images)`);
  console.log(`[listing-build] excluded ${completedCount} completed listings from static pages and sitemap`);
};

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
