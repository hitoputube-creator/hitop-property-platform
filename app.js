console.log('app.js 로드됨!');

// ── 한 번 로그인(SSO) ──
// 1) 이 브라우저에 관리자 로그인이 이미 살아 있으면 탭마다 비밀번호를 다시 묻지 않는다.
//    (실제 자료 권한은 Supabase 세션·RLS가 따로 검사한다.)
// 2) 업무센터에서 넘어온 1회용 입장권(#sso=...)이 있으면 비밀번호 없이 로그인한다.
// 매물보기: 지도·목록 높이를 헤더(검색줄 포함) 아래 남은 화면 높이에 맞춘다.
(function hitopListingsHeight() {
  if (!document.body || document.body.dataset.page !== 'listings') {
    document.addEventListener('DOMContentLoaded', () => { if (document.body.dataset.page === 'listings') hitopListingsHeight(); }, { once: true });
    return;
  }
  const fit = () => {
    const h = document.querySelector('.site-header');
    if (h) document.documentElement.style.setProperty('--lp-top', Math.round(h.getBoundingClientRect().bottom + window.scrollY) + 'px');
  };
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
})();

// 매물보기 사이드바: 바로가기 버튼 (매물접수 · 카카오 상담 · 블로그 · 계산기)
(function hitopSidebarBlogWidget() {
  const run = () => {
    if (document.body.dataset.page !== 'listings') return;
    const anchor = document.querySelector('.lp-sidebar .lp-catlist-section');
    if (!anchor || document.getElementById('lpBlogWidget')) return;
    const BLOG = 'https://blog.naver.com/newpajucity';
    const box = document.createElement('div');
    box.id = 'lpBlogWidget';
    box.className = 'lp-quick-links';
    box.innerHTML =
      '<a class="lp-quick lp-quick-blog" href="' + BLOG + '" target="_blank" rel="noopener noreferrer"><span class="lp-quick-ico">N</span>하이탑 블로그<span class="lp-quick-arrow">›</span></a>' +
      '<a class="lp-quick lp-quick-sell" href="/write-consult.html?type=sell"><span class="lp-quick-ico">🏢</span>매물접수<span class="lp-quick-arrow">›</span></a>' +
      '<a class="lp-quick lp-quick-kakao" href="https://open.kakao.com/o/snAYglwi" target="_blank" rel="noopener noreferrer"><span class="lp-quick-ico">💬</span>카카오 오픈채팅 상담<span class="lp-quick-arrow">›</span></a>' +
      '<a class="lp-quick lp-quick-calc" href="/calculator.html"><span class="lp-quick-ico">🧮</span>하이탑 계산기<span class="lp-quick-arrow">›</span></a>';
    anchor.insertAdjacentElement('afterend', box);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true }); else run();
})();

(function hitopSsoBootstrap() {
  const KEY = 'sb-xaxbkdnrzsghsabkdvzj-auth-token';
  const ADMIN = 'hh720403@gmail.com';
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const email = String((s && s.user && s.user.email) || '').toLowerCase();
      if (email === ADMIN && s.refresh_token) sessionStorage.setItem('hitopAdminLoggedIn', 'true');
      // 관리자에게만 방문자 수 등 내부 정보를 보여준다.
      if (email === ADMIN && s.refresh_token) document.documentElement.classList.add('is-admin');
    }
  } catch (_) {}
  const m = location.hash.match(/[#&]sso=([^&]+)/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  window.__hitopSsoPending = (async () => {
    try {
      const { supabase } = await import('./supabase-config.js');
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: decodeURIComponent(m[1]), type: 'email' });
      const email = String((data && data.session && data.session.user && data.session.user.email) || '').toLowerCase();
      if (!error && email === ADMIN) {
        sessionStorage.setItem('hitopAdminLoggedIn', 'true');
        if (document.getElementById('loginOverlay')) location.reload();
      }
    } catch (_) {}
  })();
})();
const SUPABASE_LISTINGS_TABLE = 'listings';
const SUPABASE_VISITORS_TABLE = 'visitors';
// 공개(비로그인) 조회 전용 뷰 — owner_name/owner_phone*/quick_*/privateDetailAddress/drive_links/description 등
// 비공개 필드는 뷰 정의 자체에서 제외되어 있다. 공개 페이지는 원본 listings 테이블을 직접 조회하지 않는다.
const SUPABASE_PUBLIC_LISTINGS_VIEW = 'public_listings';
const PUBLIC_LISTING_COLUMNS = 'id,type,title,address,status,created_at,resource_id,is_public,display_address,category1,category2,deal_type,sale_price,deposit,monthly_rent,area_m2,area_py,floor_info,zoning,detail_description,stickers,image_urls,pin_slot,last_verified_at,data';

const getListingPrintId = (item = {}) => (
  item.id || item.property_number || item.listingNo || item.listing_id || ''
);

const openListingPrintPage = (id) => {
  const printId = String(id || '').trim();
  if (!printId) return;
  window.open(`print-listing.html?id=${encodeURIComponent(printId)}`, '_blank');
};

const HITOP_SITE_ORIGIN = 'https://hitoprealty.com';
const FAVORITE_STORAGE_KEY = 'hitop_favorite_listings_v1';
const HITOP_PUBLIC_ANALYTICS_PAGES = new Set([
  'home',
  'listings',
  'listing-detail',
  'about',
  'info',
  'consult',
  'write-consult',
  'contact',
  'unj3-land-map'
]);
const HITOP_ANALYTICS_DEDUP_MS = 800;
const hitopAnalyticsClickTimes = new WeakMap();
const hitopCustomerEventTimes = new Map();

const HITOP_AD_TRACKING_CONFIG = {
  GOOGLE_ADS_ID: '',
  GOOGLE_ADS_PHONE_CONVERSION_LABEL: '',
  GOOGLE_ADS_KAKAO_CONVERSION_LABEL: '',
  GOOGLE_ADS_LEAD_CONVERSION_LABEL: '',
  META_PIXEL_ID: '',
  ENABLE_GOOGLE_ADS: false,
  ENABLE_META_PIXEL: false,
};

const HITOP_AD_ATTRIBUTION_STORAGE_KEY = 'hitop_ad_attribution_v1';
const HITOP_ALLOWED_AD_ATTRIBUTION_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
];
const HITOP_SAFE_EVENT_PARAM_KEYS = new Set([
  'listing_id',
  'page_path',
  'page_type',
  'button_location',
  'lead_type',
]);
const HITOP_GOOGLE_ADS_LABEL_BY_EVENT = {
  click_phone: 'GOOGLE_ADS_PHONE_CONVERSION_LABEL',
  click_kakao: 'GOOGLE_ADS_KAKAO_CONVERSION_LABEL',
  generate_lead: 'GOOGLE_ADS_LEAD_CONVERSION_LABEL',
};
const HITOP_META_STANDARD_EVENT_BY_EVENT = {
  click_phone: 'Contact',
  click_kakao: 'Contact',
  generate_lead: 'Lead',
};

window.HITOP_AD_TRACKING_CONFIG = HITOP_AD_TRACKING_CONFIG;

const getHitopPagePath = () => window.location.pathname || '/';

const getHitopPageType = () => {
  const page = document.body?.dataset?.page || '';
  if (page === 'listings' && document.body?.dataset?.defaultCategory) return 'listings_category';
  if (/^\/listing\/[^/]+\/?$/i.test(window.location.pathname || '')) return 'listing-detail';
  return page || 'public';
};

const sanitizeHitopAdValue = (value, maxLength = 120) => {
  const clean = String(value || '')
    .replace(/[<>"'`]/g, '')
    .replace(/[\r\n\t]/g, ' ')
    .trim();
  return clean.length > maxLength ? clean.slice(0, maxLength) : clean;
};

const readHitopAdAttribution = () => {
  const params = new URLSearchParams(window.location.search || '');
  const attribution = {};
  HITOP_ALLOWED_AD_ATTRIBUTION_KEYS.forEach((key) => {
    const value = sanitizeHitopAdValue(params.get(key), key === 'gclid' || key === 'fbclid' ? 220 : 120);
    if (value) attribution[key] = value;
  });

  try {
    if (Object.keys(attribution).length) {
      const stored = { ...attribution, landing_page_path: getHitopPagePath() };
      sessionStorage.setItem(HITOP_AD_ATTRIBUTION_STORAGE_KEY, JSON.stringify(stored));
      return stored;
    }
    const stored = JSON.parse(sessionStorage.getItem(HITOP_AD_ATTRIBUTION_STORAGE_KEY) || '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return attribution;
  }
};

const buildHitopSafeEventParams = (eventName, params = {}) => {
  const safe = {
    page_path: getHitopPagePath(),
    page_type: getHitopPageType(),
  };
  Object.entries(params || {}).forEach(([key, value]) => {
    if (!HITOP_SAFE_EVENT_PARAM_KEYS.has(key)) return;
    const clean = sanitizeHitopAdValue(value);
    if (clean) safe[key] = clean;
  });
  safe.event_type = sanitizeHitopAdValue(eventName, 40);
  return safe;
};

const isHitopPublicAnalyticsPage = () => {
  const page = document.body?.dataset?.page || '';
  const path = window.location.pathname || '';
  if (page.startsWith('admin') || path.includes('/hitop-ai-workcenter/') || /^\/admin/i.test(path)) return false;
  return HITOP_PUBLIC_ANALYTICS_PAGES.has(page) || /^\/listing\/[^/]+\/?$/i.test(path);
};

const normalizeHitopListingId = (value) => {
  const clean = String(value || '').trim();
  return /^[A-Za-z0-9_-]{3,100}$/.test(clean) ? clean : '';
};

const getHitopListingId = (element, fallback) => {
  const fromElement = normalizeHitopListingId(element?.dataset?.listingId)
    || normalizeHitopListingId(element?.closest?.('[data-listing-id]')?.dataset?.listingId)
    || normalizeHitopListingId(document.getElementById('listingModal')?.dataset?.listingId)
    || normalizeHitopListingId(fallback)
    || normalizeHitopListingId(window.HITOP_STATIC_LISTING_ID)
    || normalizeHitopListingId(new URLSearchParams(window.location.search).get('id'));
  if (fromElement) return fromElement;
  const match = (window.location.pathname || '').match(/^\/listing\/([^/]+)\/?$/i);
  return normalizeHitopListingId(match?.[1]);
};

const getHitopButtonLocation = (element) => {
  if (!element) return 'unknown';
  if (element.dataset?.buttonLocation) return element.dataset.buttonLocation;
  if (element.closest('#listingModal')) return 'listing_modal';
  if (element.closest('.top-bar')) return 'top_bar';
  if (element.closest('.info-contact-section')) return 'home_contact_section';
  if (element.closest('.lp-sidebar')) return 'listings_sidebar';
  if (element.closest('.footer-v2-btns') || element.closest('.site-footer')) return 'footer';
  if (element.closest('.contact-info-row')) return 'contact_card';
  if (element.closest('.info-consult-box')) return 'info_consult';
  if (element.matches('.fv2-tel, .fv2-kakao')) return 'floating_footer';
  return 'content';
};

const shouldTrackHitopClick = (element, eventName) => {
  if (!element) return false;
  const now = Date.now();
  const previous = hitopAnalyticsClickTimes.get(element) || {};
  if (previous[eventName] && now - previous[eventName] < HITOP_ANALYTICS_DEDUP_MS) return false;
  previous[eventName] = now;
  hitopAnalyticsClickTimes.set(element, previous);
  return true;
};

const shouldTrackHitopCustomerEvent = (eventName, params = {}) => {
  const now = Date.now();
  const key = [
    eventName,
    getHitopPagePath(),
    params.listing_id || '',
    params.button_location || '',
    params.lead_type || '',
  ].join('|');
  const previous = hitopCustomerEventTimes.get(key) || 0;
  if (previous && now - previous < HITOP_ANALYTICS_DEDUP_MS) return false;
  hitopCustomerEventTimes.set(key, now);
  return true;
};

const isGoogleAdsReady = () => (
  HITOP_AD_TRACKING_CONFIG.ENABLE_GOOGLE_ADS === true
  && /^AW-\d+$/i.test(HITOP_AD_TRACKING_CONFIG.GOOGLE_ADS_ID || '')
  && typeof window.gtag === 'function'
);

const initHitopGoogleAdsTracking = () => {
  if (window.__hitopGoogleAdsReady || !isHitopPublicAnalyticsPage() || !isGoogleAdsReady()) return;
  window.__hitopGoogleAdsReady = true;
  window.gtag('config', HITOP_AD_TRACKING_CONFIG.GOOGLE_ADS_ID);
};

const sendHitopGoogleAdsConversion = (eventName, params = {}) => {
  if (!isHitopPublicAnalyticsPage() || !isGoogleAdsReady()) return false;
  const labelKey = HITOP_GOOGLE_ADS_LABEL_BY_EVENT[eventName];
  const label = sanitizeHitopAdValue(HITOP_AD_TRACKING_CONFIG[labelKey] || '', 120);
  if (!label) return false;
  initHitopGoogleAdsTracking();
  window.gtag('event', 'conversion', {
    send_to: `${HITOP_AD_TRACKING_CONFIG.GOOGLE_ADS_ID}/${label}`,
    page_path: params.page_path || getHitopPagePath(),
    page_type: params.page_type || getHitopPageType(),
    event_type: eventName,
    ...(params.button_location ? { button_location: params.button_location } : {}),
    ...(params.listing_id ? { listing_id: params.listing_id } : {}),
  });
  return true;
};

const isMetaPixelReady = () => (
  HITOP_AD_TRACKING_CONFIG.ENABLE_META_PIXEL === true
  && /^\d{6,30}$/.test(HITOP_AD_TRACKING_CONFIG.META_PIXEL_ID || '')
);

const loadHitopMetaPixel = () => {
  if (window.__hitopMetaPixelReady || !isHitopPublicAnalyticsPage() || !isMetaPixelReady()) return false;
  window.__hitopMetaPixelReady = true;
  /* Meta standard events are for ad optimization; matching trackCustom events
     keep local event names aligned with GA4. Count them separately in Meta to avoid double-reporting. */
  (function(f,b,e,v,n,t,s) {
    if (f.fbq) return;
    n = f.fbq = function(){ n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = true;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', HITOP_AD_TRACKING_CONFIG.META_PIXEL_ID);
  window.fbq('track', 'PageView', {
    page_path: getHitopPagePath(),
    page_type: getHitopPageType(),
  });
  return true;
};

const sendHitopMetaEvent = (eventName, params = {}) => {
  if (!isHitopPublicAnalyticsPage() || !isMetaPixelReady()) return false;
  loadHitopMetaPixel();
  if (typeof window.fbq !== 'function') return false;
  const metaParams = {
    page_path: params.page_path || getHitopPagePath(),
    page_type: params.page_type || getHitopPageType(),
    event_type: eventName,
    ...(params.button_location ? { button_location: params.button_location } : {}),
    ...(params.listing_id ? { listing_id: params.listing_id } : {}),
  };
  const standardEvent = HITOP_META_STANDARD_EVENT_BY_EVENT[eventName];
  if (standardEvent) window.fbq('track', standardEvent, metaParams);
  window.fbq('trackCustom', eventName, metaParams);
  return true;
};

const sendHitopAnalyticsEvent = (eventName, params = {}) => {
  if (!isHitopPublicAnalyticsPage() || typeof window.gtag !== 'function') return false;
  const payload = {
    send_to: 'G-Z8XP3W0Z8G',
    page_path: getHitopPagePath(),
    page_type: getHitopPageType(),
    ...params
  };
  Object.keys(payload).forEach(key => {
    if (payload[key] === undefined || payload[key] === null || payload[key] === '') delete payload[key];
  });
  window.gtag('event', eventName, payload);
  return true;
};

const trackHitopCustomerAction = (eventName, params = {}) => {
  if (!isHitopPublicAnalyticsPage()) return false;
  const safeParams = buildHitopSafeEventParams(eventName, params);
  if (!shouldTrackHitopCustomerEvent(eventName, safeParams)) return false;
  const sentGa4 = sendHitopAnalyticsEvent(eventName, safeParams);
  sendHitopGoogleAdsConversion(eventName, safeParams);
  sendHitopMetaEvent(eventName, safeParams);
  return sentGa4;
};

const trackHitopGenerateLead = (params = {}) => {
  const listingId = getHitopListingId(null, params.listing_id);
  return trackHitopCustomerAction('generate_lead', {
    lead_type: params.lead_type || 'consultation',
    ...(listingId ? { listing_id: listingId } : {})
  });
};

const setupHitopAnalyticsTracking = () => {
  if (window.__hitopAnalyticsTrackingReady || !isHitopPublicAnalyticsPage()) return;
  window.__hitopAnalyticsTrackingReady = true;
  document.addEventListener('click', (event) => {
    const anchor = event.target?.closest?.('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    const absoluteHref = anchor.href || href;
    const isPhone = href.trim().toLowerCase().startsWith('tel:');
    const isKakao = /(^|\/\/)(open\.)?kakao\.com/i.test(absoluteHref) || /kakao/i.test(anchor.className || '');
    if (!isPhone && !isKakao) return;

    const eventName = isPhone ? 'click_phone' : 'click_kakao';
    if (!shouldTrackHitopClick(anchor, eventName)) return;
    const listingId = getHitopListingId(anchor);
    trackHitopCustomerAction(eventName, {
      button_location: getHitopButtonLocation(anchor),
      ...(listingId ? { listing_id: listingId } : {})
    });
  }, true);
};

window.hitopTrackGenerateLead = trackHitopGenerateLead;
window.hitopTrackCustomerEvent = trackHitopCustomerAction;
window.hitopGetAdAttribution = readHitopAdAttribution;

const escapeHTML = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const getListingDetailPath = (itemOrId = {}) => {
  const id = typeof itemOrId === 'object'
    ? (itemOrId.id || itemOrId.listing_id || itemOrId.listingNo || '')
    : itemOrId;
  const cleanId = String(id || '').trim();
  return cleanId ? `/listing/${encodeURIComponent(cleanId)}/` : '';
};

const getListingDetailUrl = (itemOrId = {}) => getListingDetailPath(itemOrId) || 'listings.html';
const getListingDetailAbsoluteUrl = (itemOrId = {}) => {
  const path = getListingDetailPath(itemOrId);
  return path ? `${HITOP_SITE_ORIGIN}${path}` : `${HITOP_SITE_ORIGIN}/listings.html`;
};

const getListingVerifiedDate = (item = {}) => String(item.lastVerifiedAt || item.last_verified_at || '').slice(0, 10);
// 확인일은 최근 60일 이내일 때만 손님에게 보여준다 (오래된 날짜는 오히려 신뢰를 떨어뜨림).
const LISTING_VERIFIED_SHOW_DAYS = 60;
const getListingVerifiedBadgeHTML = (item = {}, className = 'listing-verified-badge') => {
  const date = getListingVerifiedDate(item);
  if (!date) return '';
  const age = (Date.now() - new Date(date + 'T00:00:00+09:00').getTime()) / 86400000;
  if (!(age >= -1 && age <= LISTING_VERIFIED_SHOW_DAYS)) return '';
  return `<span class="${className}">확인 ${escapeHTML(date)}</span>`;
};

const getListingVerificationDateKey = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch (_) {
    return new Date(Date.now() + (9 * 60 * 60 * 1000)).toISOString().slice(0, 10);
  }
};

const showSiteToast = (message) => {
  let toast = document.getElementById('siteToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'siteToast';
    toast.className = 'site-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showSiteToast._timer);
  showSiteToast._timer = window.setTimeout(() => toast.classList.remove('show'), 1800);
};

const writeClipboardText = async (text) => {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  document.execCommand('copy');
  input.remove();
};

const copyListingLink = async (item = {}) => {
  try {
    await writeClipboardText(getListingDetailAbsoluteUrl(item));
    showSiteToast('매물 링크를 복사했습니다.');
  } catch (err) {
    console.error('Listing link copy failed:', err);
    showSiteToast('링크 복사에 실패했습니다.');
  }
};

const getFavoriteIds = () => {
  try {
    return JSON.parse(localStorage.getItem(FAVORITE_STORAGE_KEY) || '[]').map(String);
  } catch (_) {
    return [];
  }
};

const setFavoriteIds = (ids) => localStorage.setItem(FAVORITE_STORAGE_KEY, JSON.stringify([...new Set(ids.map(String))]));
const isFavoriteListing = (id) => getFavoriteIds().includes(String(id || ''));
const toggleFavoriteListing = (id) => {
  const cleanId = String(id || '');
  if (!cleanId) return false;
  const ids = getFavoriteIds();
  const next = ids.includes(cleanId) ? ids.filter(v => v !== cleanId) : [...ids, cleanId];
  setFavoriteIds(next);
  return next.includes(cleanId);
};

const refreshFavoriteButtons = () => {
  document.querySelectorAll('[data-favorite-id]').forEach(btn => {
    const active = isFavoriteListing(btn.dataset.favoriteId);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.textContent = active ? '♥' : '♡';
    btn.setAttribute('aria-label', active ? '찜 해제' : '찜하기');
    btn.title = active ? '찜 해제' : '찜하기';
  });
};

const shareListing = async (item = {}) => {
  const url = getListingDetailAbsoluteUrl(item);
  const title = item.title || '하이탑부동산 매물';
  if (navigator.share) {
    try {
      await navigator.share({ title, text: title, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  await copyListingLink(item);
};

// 매물종류 표시 라벨 (전역 — 모든 함수에서 접근 가능)

const CAT_LABELS = {
  "shop": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "office": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "store": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "retail": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "commercial": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "factory": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "warehouse": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "land": "\ud1a0\uc9c0",
  "residential": "\uc8fc\uac70\uc6a9",
  "apartment": "\uc8fc\uac70\uc6a9",
  "officetel": "\uc8fc\uac70\uc6a9",
  "house": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "detached": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "singlehouse": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "building": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\uacf5\uc7a5\ucc3d\uace0": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "\uacf5\uc7a5\u00b7\ucc3d\uace0": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "\uacf5\uc7a5/\ucc3d\uace0": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "\uc0c1\uac00": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\ube4c\ub529": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\u00b7\ube4c\ub529": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\ud1a0\uc9c0": "\ud1a0\uc9c0",
  "\ud1a0\uc9c0\u00b7\uac1c\ubc1c": "\ud1a0\uc9c0",
  "\uc8fc\uac70\uc6a9": "\uc8fc\uac70\uc6a9",
  "\uc624\ud53c\uc2a4\ud154": "\uc8fc\uac70\uc6a9",
  "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815": "\uc8fc\uac70\uc6a9",
  "\uc544\ud30c\ud2b8": "\uc8fc\uac70\uc6a9",
  "\ub2e8\ub3c5\uc8fc\ud0dd": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd": "\uc8fc\uac70\uc6a9",
  "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd",
  "\uac74\ubb3c": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\ube4c\ub529": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\uac74\ubb3c\ube4c\ub529": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\uac74\ubb3c\u00b7\ube4c\ub529": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\uae30\ud0c0": "\uae30\ud0c0"
};

const CATEGORY_MAP = {
  "\uacf5\uc7a5\ucc3d\uace0": [
    "\uacf5\uc7a5",
    "\ucc3d\uace0",
    "\uacf5\uc7a5\ucc3d\uace0"
  ],
  "\uc0c1\uac00\uc0ac\ubb34\uc2e4": [
    "\uc0c1\uac00",
    "\uc0ac\ubb34\uc2e4",
    "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130"
  ],
  "\ud1a0\uc9c0": [
    "\ud1a0\uc9c0",
    "시행부지",
    "\uc784\uc57c",
    "\ub18d\uc9c0",
    "\ud0dd\uc9c0"
  ],
  "\uc8fc\uac70\uc6a9": [
    "\uc544\ud30c\ud2b8",
    "\uc624\ud53c\uc2a4\ud154",
    "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815"
  ],
  "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd": [
    "\ub2e8\ub3c5\uc8fc\ud0dd",
    "\uc804\uc6d0\uc8fc\ud0dd"
  ],
  "\uac74\ubb3c\ube4c\ub529": [
    "\uac74\ubb3c",
    "\ube4c\ub529",
    "\uc0c1\uac00\uc8fc\ud0dd",
    "\ub2e4\uac00\uad6c\uc8fc\ud0dd"
  ]
};

const PT_TO_CAT1 = {
  "shop": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "office": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "store": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "retail": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "commercial": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "factory": "\uacf5\uc7a5\ucc3d\uace0",
  "warehouse": "\uacf5\uc7a5\ucc3d\uace0",
  "land": "\ud1a0\uc9c0",
  "residential": "\uc8fc\uac70\uc6a9",
  "apartment": "\uc8fc\uac70\uc6a9",
  "officetel": "\uc8fc\uac70\uc6a9",
  "house": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "detached": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "singlehouse": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "building": "\uac74\ubb3c\ube4c\ub529",
  "\uacf5\uc7a5\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uacf5\uc7a5\u00b7\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uacf5\uc7a5/\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uc0c1\uac00": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc624\ud53c\uc2a4": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\ube4c\ub529": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\u00b7\ube4c\ub529": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\uc0c1\uac00\u00b7\ube4c\ub529\u00b7\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\uc0ac\ubb34\uc2e4",
  "\ud1a0\uc9c0": "\ud1a0\uc9c0",
  "\ud1a0\uc9c0\u00b7\uac1c\ubc1c": "\ud1a0\uc9c0",
  "\uc784\uc57c": "\ud1a0\uc9c0",
  "\ub18d\uc9c0": "\ud1a0\uc9c0",
  "\ud0dd\uc9c0": "\ud1a0\uc9c0",
  "\uc8fc\uac70\uc6a9": "\uc8fc\uac70\uc6a9",
  "\uc544\ud30c\ud2b8": "\uc8fc\uac70\uc6a9",
  "\uc624\ud53c\uc2a4\ud154": "\uc8fc\uac70\uc6a9",
  "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815": "\uc8fc\uac70\uc6a9",
  "\ub2e8\ub3c5\uc8fc\ud0dd": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd",
  "\uac74\ubb3c": "\uac74\ubb3c\ube4c\ub529",
  "\ube4c\ub529": "\uac74\ubb3c\ube4c\ub529",
  "\uac74\ubb3c\ube4c\ub529": "\uac74\ubb3c\ube4c\ub529",
  "\uac74\ubb3c\u00b7\ube4c\ub529": "\uac74\ubb3c\ube4c\ub529",
  "\uc0c1\uac00\uc8fc\ud0dd": "\uac74\ubb3c\ube4c\ub529",
  "\ub2e4\uac00\uad6c\uc8fc\ud0dd": "\uac74\ubb3c\ube4c\ub529",
  "\uae30\ud0c0": "\uae30\ud0c0"
};

const PT_TO_CAT2 = {
  "shop": "\uc0c1\uac00",
  "office": "\uc0ac\ubb34\uc2e4",
  "store": "\uc0c1\uac00",
  "retail": "\uc0c1\uac00",
  "commercial": "\uc0c1\uac00",
  "factory": "\uacf5\uc7a5",
  "warehouse": "\ucc3d\uace0",
  "land": "\ud1a0\uc9c0",
  "residential": "\uc624\ud53c\uc2a4\ud154",
  "apartment": "\uc544\ud30c\ud2b8",
  "officetel": "\uc624\ud53c\uc2a4\ud154",
  "house": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "detached": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "singlehouse": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "building": "\ube4c\ub529",
  "\uacf5\uc7a5\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uacf5\uc7a5\u00b7\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uacf5\uc7a5/\ucc3d\uace0": "\uacf5\uc7a5\ucc3d\uace0",
  "\uacf5\uc7a5": "\uacf5\uc7a5",
  "\ucc3d\uace0": "\ucc3d\uace0",
  "\uc0c1\uac00": "\uc0c1\uac00",
  "\uc0ac\ubb34\uc2e4": "\uc0ac\ubb34\uc2e4",
  "\uc624\ud53c\uc2a4": "\uc0ac\ubb34\uc2e4",
  "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130": "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130",
  "\uc0c1\uac00\ube4c\ub529": "\uc0c1\uac00",
  "\uc0c1\uac00\u00b7\ube4c\ub529": "\uc0c1\uac00",
  "\uc0c1\uac00\u00b7\ube4c\ub529\u00b7\uc0ac\ubb34\uc2e4": "\uc0c1\uac00",
  "\ud1a0\uc9c0": "\ud1a0\uc9c0",
  "\uc784\uc57c": "\uc784\uc57c",
  "\ub18d\uc9c0": "\ub18d\uc9c0",
  "\ud0dd\uc9c0": "\ud0dd\uc9c0",
  "\uc544\ud30c\ud2b8": "\uc544\ud30c\ud2b8",
  "\uc624\ud53c\uc2a4\ud154": "\uc624\ud53c\uc2a4\ud154",
  "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815": "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815",
  "\ub2e8\ub3c5\uc8fc\ud0dd": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "\uc804\uc6d0\uc8fc\ud0dd": "\uc804\uc6d0\uc8fc\ud0dd",
  "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "\ub2e8\ub3c5\u00b7\uc804\uc6d0\uc8fc\ud0dd": "\ub2e8\ub3c5\uc8fc\ud0dd",
  "\uac74\ubb3c": "\uac74\ubb3c",
  "\ube4c\ub529": "\ube4c\ub529",
  "\uac74\ubb3c\ube4c\ub529": "\ube4c\ub529",
  "\uac74\ubb3c\u00b7\ube4c\ub529": "\ube4c\ub529",
  "\uc0c1\uac00\uc8fc\ud0dd": "\uc0c1\uac00\uc8fc\ud0dd",
  "\ub2e4\uac00\uad6c\uc8fc\ud0dd": "\ub2e4\uac00\uad6c\uc8fc\ud0dd",
  "\uae30\ud0c0": "\uae30\ud0c0"
};

const derivePropertyType = (cat1, cat2) => {
  if (cat1 === "\uacf5\uc7a5\ucc3d\uace0") return "\uacf5\uc7a5\ucc3d\uace0";
  if (cat1 === "\uc0c1\uac00\uc0ac\ubb34\uc2e4") return cat2 === "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130" ? "\uc9c0\uc2dd\uc0b0\uc5c5\uc13c\ud130" : (cat2 || "\uc0c1\uac00");
  if (cat1 === "\ud1a0\uc9c0") return "\ud1a0\uc9c0";
  if (cat1 === "\uc8fc\uac70\uc6a9") return cat2 === "\uc544\ud30c\ud2b8" ? "\ud790\uc2a4\ud14c\uc774\ud2b8\ub354\uc6b4\uc815" : (cat2 || "\uc624\ud53c\uc2a4\ud154");
  if (cat1 === "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd") return cat2 || "\ub2e8\ub3c5\uc8fc\ud0dd";
  if (cat1 === "\uac74\ubb3c\ube4c\ub529") return cat2 || "\uac74\ubb3c\ube4c\ub529";
  return cat1 || '';
};

const getCategory1 = (item = {}) => {
  if (typeof item === 'string') {
    const raw = item.trim();
    return PT_TO_CAT1[raw] || PT_TO_CAT1[raw.toLowerCase()] || raw;
  }
  const rawCat1 = String(item.category1 || '').trim();
  if (rawCat1) {
    return PT_TO_CAT1[rawCat1] || PT_TO_CAT1[rawCat1.toLowerCase()] || rawCat1;
  }
  const rawType = String(item.propertyType || item.category || item.type || '').trim();
  return PT_TO_CAT1[rawType] || PT_TO_CAT1[rawType.toLowerCase()] || rawType;
};

// category2(2차구분) 정규화 — category1과 동일하게 legacy propertyType/type도 PT_TO_CAT2로 폴백
const getCategory2 = (item = {}) => {
  const rawCat2 = String(item.category2 || '').trim();
  if (rawCat2) return rawCat2;
  const rawType = String(item.propertyType || item.type || '').trim();
  return PT_TO_CAT2[rawType] || PT_TO_CAT2[rawType.toLowerCase()] || '';
};

const CAT1_DISPLAY = {
  "\uacf5\uc7a5\ucc3d\uace0": "\uacf5\uc7a5\u00b7\ucc3d\uace0",
  "\uc0c1\uac00\uc0ac\ubb34\uc2e4": "\uc0c1\uac00\u00b7\uc0ac\ubb34\uc2e4",
  "\ud1a0\uc9c0": "\ud1a0\uc9c0",
  "\uc8fc\uac70\uc6a9": "\uc8fc\uac70\uc6a9",
  "\ub2e8\ub3c5\uc804\uc6d0\uc8fc\ud0dd": "\uc8fc\uac70\uc6a9",
  "\uac74\ubb3c\ube4c\ub529": "\uac74\ubb3c\u00b7\ube4c\ub529",
  "\uae30\ud0c0": "\uae30\ud0c0"
};

const getPropertyTypeLabel = (value) => {
  if (value && typeof value === 'object') {
    const cat1 = getCategory1(value);
    return CAT1_DISPLAY[cat1] || CAT_LABELS[cat1] || cat1 || '-';
  }
  const v = String(value || '').trim();
  if (!v) return '-';
  const lower = v.toLowerCase();
  const cat1 = PT_TO_CAT1[v] || PT_TO_CAT1[lower] || v;
  return CAT1_DISPLAY[cat1] || CAT_LABELS[v] || CAT_LABELS[lower] || v || '-';
};

const normalizeCategoryParam = (value) => getCategory1(String(value || '').trim());

// 고객 화면용 단축 매물번호: 영문1자 + 숫자4자리 (내부 id 불변)
const getShortListingNo = (item) => {
  const id = String(item.id || '');
  const last4 = id.replace(/\D/g, '').slice(-4);
  if (!last4) return item.property_number || item.listingNo || id;
  const cat1 = getCategory1(item);
  const cat2 = String(item.category2 || '').trim();
  let prefix = 'P';
  if      (cat1 === '상가사무실')   prefix = 'S';
  else if (cat1 === '토지')         prefix = 'L';
  else if (cat1 === '공장창고')     prefix = 'F';
  else if (cat1 === '건물빌딩')     prefix = 'B';
  else if (cat1 === '단독전원주택') prefix = 'V';
  else if (cat1 === '주거용') {
    prefix = (cat2.includes('오피스텔') || cat2 === 'officetel') ? 'O' : 'H';
  }
  return prefix + last4;
};

const M2_PER_PY = 3.305785;

// 면적 숫자 표기: 천 단위 쉼표, 의미 없는 소수점 0은 생략 (72082.00 → 72,082)
const formatAreaNumber = (value) => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
// ㎡와 평을 함께 표시, 한쪽만 있으면 환산
const formatAreaPair = (m2, py) => {
  const positive = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
  const m = positive(m2), p = positive(py);
  if (!m && !p) return '';
  return `${formatAreaNumber(m ?? p * M2_PER_PY)}㎡ / ${formatAreaNumber(p ?? m / M2_PER_PY)}평`;
};

const toPyeong = (m2) => {
  const n = Number(m2);
  if (!Number.isFinite(n) || n <= 0) return '';
  return (n / M2_PER_PY).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const getAreaSummaryParts = (listing = {}) => {
  const exclusive = listing.exclusiveArea ?? listing.privateArea ?? listing.areaExclusive ?? listing.exclusiveAreaM2 ?? listing.area_m2 ?? listing.area;
  const supply = listing.supplyArea ?? listing.grossArea ?? listing.areaSupply ?? listing.supplyAreaM2 ?? listing.supply_m2 ?? listing.contractArea;
  return [
    { label: '전용', value: exclusive },
    { label: '공급', value: supply },
  ]
    .map(part => ({ label: part.label, m2: Number(part.value) }))
    .filter(part => Number.isFinite(part.m2) && part.m2 > 0);
};

const formatAreaSummaryM2 = (listing = {}) => {
  const parts = getAreaSummaryParts(listing);
  if (!parts.length) return '-';
  return parts
    .map(part => `${part.label} ${part.m2.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}㎡`)
    .join(' / ');
};

const formatAreaSummaryPy = (listing = {}) => {
  const parts = getAreaSummaryParts(listing);
  if (!parts.length) return '-';
  return parts
    .map(part => `${part.label} ${toPyeong(part.m2)}평`)
    .join(' / ');
};

function formatParkingCount(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '0') return '-';
  if (raw.includes('대')) return raw;
  if (/^\d+(\.\d+)?$/.test(raw)) return `${raw}대`;
  return raw;
}

const getParkingText = (item = {}) => formatParkingCount(item.parkingCount ?? item.parkingSpaces ?? item.parking);
const getParkingMetaHTML = (item = {}, className = 'parking-meta') => {
  const parking = getParkingText(item);
  return parking === '-' ? '' : `<div class="${className}">주차 ${parking}</div>`;
};

const PROPERTY_FIELDS = {
  '공장창고': {
    dealTypes: ['매매','임대'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true}],
      '임대': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true},{key:'managementFee',label:'관리비'}]
    },
    infoFields: [
      {key:'landArea',label:'대지면적',suffix:'㎡'},{key:'buildingArea',label:'건축면적',suffix:'㎡'},
      {key:'totalArea',label:'연면적',suffix:'㎡'},{key:'floor',label:'층정보'},
      {key:'direction',label:'방향'},{key:'mainUse',label:'주용도'},
      {key:'office',label:'사무실/화장실'},{key:'parking',label:'주차'},
      {key:'elevator',label:'엘리베이터'},{key:'approvalDate',label:'사용승인일'}
    ]
  },
  '상가': {
    dealTypes: ['매매','임대'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true},{key:'presalePrice',label:'분양가',money:true},{key:'premium',label:'권리금'}],
      '임대': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true},{key:'premium',label:'권리금'},{key:'managementFee',label:'관리비'}]
    },
    infoFields: [
      {key:'contractArea',label:'계약면적',suffix:'㎡'},{key:'exclusiveArea',label:'전용면적',suffix:'㎡'},
      {key:'floor',label:'해당층/총층'},{key:'moveInDate',label:'입주가능일'},
      {key:'direction',label:'방향'},{key:'currentBusiness',label:'현재업종'},
      {key:'recommendBusiness',label:'추천업종'},{key:'parking',label:'주차'},
      {key:'heating',label:'난방'},{key:'buildingUse',label:'건축물용도'},
      {key:'approvalDate',label:'사용승인일'}
    ]
  },
  '오피스텔': {
    dealTypes: ['매매','전세','월세'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true}],
      '전세': [{key:'deposit',label:'보증금',money:true}],
      '월세': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true},{key:'managementFee',label:'관리비'}]
    },
    infoFields: [
      {key:'contractArea',label:'계약면적',suffix:'㎡'},{key:'exclusiveArea',label:'전용면적',suffix:'㎡'},
      {key:'floor',label:'해당층/총층'},{key:'rooms',label:'방수/욕실수'},
      {key:'direction',label:'방향'},{key:'managementFee',label:'관리비'},
      {key:'heating',label:'난방'},{key:'moveInDate',label:'입주가능일'},
      {key:'parking',label:'주차'},{key:'buildingUse',label:'건축물용도'}
    ]
  },
  '토지': {
    dealTypes: ['매매','임대'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true}],
      '임대': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true}]
    },
    infoFields: [
      {key:'landArea',label:'대지면적',suffix:'㎡'},{key:'zoningArea',label:'용도지역'},
      {key:'currentUse',label:'현재용도'},{key:'recommendedUse',label:'추천용도'},
      {key:'landUse',label:'국토이용'},{key:'urbanPlanning',label:'도시계획'},
      {key:'buildingPermit',label:'건축허가'},{key:'landTransactionPermit',label:'토지거래허가'},
      {key:'accessRoad',label:'진입도로'}
    ]
  },
  '힐스테이트더운정': {
    dealTypes: ['매매','전세','월세'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true},{key:'presalePrice',label:'분양가',money:true}],
      '전세': [{key:'deposit',label:'보증금',money:true}],
      '월세': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true},{key:'managementFee',label:'관리비'}]
    },
    infoFields: [
      {key:'subType',label:'구분(아파트/오피스텔)'},{key:'contractArea',label:'계약면적',suffix:'㎡'},
      {key:'exclusiveArea',label:'전용면적',suffix:'㎡'},{key:'floor',label:'해당층/총층'},
      {key:'rooms',label:'방수/욕실수'},{key:'direction',label:'방향'},
      {key:'managementFee',label:'관리비'},{key:'heating',label:'난방'},
      {key:'moveInDate',label:'입주가능일'},{key:'parking',label:'주차'}
    ]
  },
  '단독주택': {
    dealTypes: ['매매','전세','월세'],
    priceConfig: {
      '매매': [{key:'salePrice',label:'매매가',money:true}],
      '전세': [{key:'deposit',label:'보증금',money:true}],
      '월세': [{key:'deposit',label:'보증금',money:true},{key:'monthlyRent',label:'월세',money:true}]
    },
    infoFields: [
      {key:'landArea',label:'대지면적',suffix:'㎡'},{key:'buildingArea',label:'건축면적',suffix:'㎡'},
      {key:'floor',label:'층수'},{key:'rooms',label:'방수/욕실수'},
      {key:'parking',label:'주차'},{key:'heating',label:'난방'},
      {key:'buildYear',label:'준공년도'},{key:'moveInDate',label:'입주가능일'}
    ]
  }
};

// Supabase listings CRUD helpers
const _supabaseCfg = () => import('./supabase-config.js');

const asArray = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
};

const PROMOTION_STICKERS = ['추천매물', '급매물', '수익형', '역세권', '즉시입주', '단독공장', '민원적음', '추천업종', '권리금없음'];
const STICKER_ALIASES = {
  '추천': '추천매물',
  '급매': '급매물',
  '급매물': '급매물',
  '권리금 없음': '권리금없음'
};

const normalizeStickerValue = (value) => {
  const text = String(value ?? '').replace(/[⭐🔥📌]/g, '').trim();
  if (!text) return '';
  return STICKER_ALIASES[text] || text;
};

const stickerValuesFrom = (value) => {
  if (Array.isArray(value)) return value.flatMap(stickerValuesFrom);
  if (typeof value === 'string') {
    return value.split(/[,|]/).map(normalizeStickerValue).filter(Boolean);
  }
  return [];
};

const normalizePromotionStickers = (listing = {}) => {
  const merged = [
    ...stickerValuesFrom(listing.stickers),
    ...stickerValuesFrom(listing.promotionStickers),
    ...stickerValuesFrom(listing.promotion_stickers),
    ...stickerValuesFrom(listing.badges),
    ...stickerValuesFrom(listing.tags),
    ...stickerValuesFrom(listing.labels),
  ];

  if (listing.isRecommended === true || listing.isRecommended === 'true' || listing.is_recommended === true || listing.is_recommended === 'true') {
    merged.push('추천매물');
  }
  if (listing.isUrgent === true || listing.isUrgent === 'true' || listing.is_urgent === true || listing.is_urgent === 'true') {
    merged.push('급매물');
  }

  const allowed = new Set(PROMOTION_STICKERS);
  const selected = new Set(merged.map(normalizeStickerValue).filter(v => allowed.has(v)));
  return PROMOTION_STICKERS.filter(v => selected.has(v));
};

const hasPromotionSticker = (item, sticker) => normalizePromotionStickers(item).includes(sticker);

const getPromotionStickerHTML = (item, className = 'promo-sticker') => (
  normalizePromotionStickers(item)
    .map(sticker => `<span class="${className}">${sticker}</span>`)
    .join('')
);

const asNumberOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const cleanObject = (obj) => Object.fromEntries(
  Object.entries(obj).filter(([, value]) => value !== undefined)
);

function normalizeSupabaseListing(row) {
  const d = row.data && typeof row.data === 'object' ? row.data : {};
  const category1 = row.category1 ?? d.category1 ?? '';
  const category2 = row.category2 ?? d.category2 ?? '';
  const propertyType = d.propertyType || d.property_type || row.type || derivePropertyType(category1, category2) || category1;
  // row.stickers(실제 컬럼)가 정의되어 있으면 우선 사용, 없으면 JSONB data.stickers 폴백
  const stickerSource = Array.isArray(row.stickers) ? row.stickers : stickerValuesFrom(d.stickers);
  const stickers = normalizePromotionStickers({
    ...d,
    ...row,
    stickers: stickerValuesFrom(stickerSource),
  });
  return {
    ...d,
    id: row.id,
    type: row.type ?? d.type ?? propertyType,
    title: row.title ?? d.title ?? '',
    address: row.address ?? d.address ?? '',
    publicAddress: d.publicAddress ?? d.public_address ?? row.display_address ?? d.displayAddress ?? d.display_address ?? '',
    mapAddress: d.mapAddress ?? d.map_address ?? row.address ?? d.address ?? d.privateAddress ?? d.private_address ?? d.locationAddress ?? d.location_address ?? d.roadAddress ?? d.road_address ?? d.jibunAddress ?? d.jibun_address ?? '',
    privateDetailAddress: d.privateDetailAddress ?? d.private_detail_address ?? d.detailAddress ?? d.detail_address ?? '',
    roadAddress: d.roadAddress ?? d.road_address ?? '',
    jibunAddress: d.jibunAddress ?? d.jibun_address ?? '',
    status: row.status ?? d.status ?? '',
    description: row.detail_description ?? row.description ?? d.description ?? d.detailDescription ?? '',
    resource_id: row.resource_id ?? d.resource_id ?? d.resourceId ?? null,
    createdAt: row.created_at ?? d.createdAt ?? d.created_at ?? null,
    updatedAt: row.updated_at ?? d.updatedAt ?? d.updated_at ?? null,
    lastVerifiedAt: row.last_verified_at ?? d.lastVerifiedAt ?? d.last_verified_at ?? null,
    last_verified_at: row.last_verified_at ?? d.lastVerifiedAt ?? d.last_verified_at ?? null,
    is_public: row.is_public ?? d.is_public ?? false,
    displayAddress: row.display_address ?? d.displayAddress ?? d.display_address ?? d.publicAddress ?? d.public_address ?? '',
    category1,
    category2,
    dealType: row.deal_type ?? d.dealType ?? d.deal_type ?? '',
    salePrice: row.sale_price ?? d.salePrice ?? d.sale_price ?? '',
    deposit: row.deposit ?? d.deposit ?? '',
    monthlyRent: row.monthly_rent ?? d.monthlyRent ?? d.monthly_rent ?? '',
    areaM2: row.area_m2 ?? d.areaM2 ?? d.area_m2 ?? d.area ?? null,
    areaPy: row.area_py ?? d.areaPy ?? d.area_py ?? null,
    area: row.area_m2 ?? d.area ?? d.areaM2 ?? d.area_m2 ?? null,
    floorInfo: row.floor_info ?? d.floorInfo ?? d.floor_info ?? d.floor ?? '',
    zoning: row.zoning ?? d.zoning ?? d.zoningArea ?? '',
    parkingCount: row.parking_count ?? d.parkingCount ?? d.parking_count ?? d.parkingSpaces ?? d.parking_spaces ?? d.parking ?? '',
    parking: row.parking_count ?? d.parking ?? d.parkingCount ?? d.parking_count ?? '',
    detailDescription: row.detail_description ?? d.detailDescription ?? d.detail_description ?? '',
    stickers,
    imageUrls: asArray(row.image_urls ?? d.imageUrls ?? d.image_urls ?? d.imageUrl),
    propertyType,
    listingNo: d.listingNo ?? d.listing_no ?? row.resource_id ?? '',
    property_number: d.property_number ?? d.listingNo ?? d.listing_no ?? row.resource_id ?? '',
    is_completed: d.is_completed ?? false,
    pinSlot: Number(row.pin_slot ?? d.pinSlot ?? d.pin_slot ?? 0),
  };
}

function toSupabaseListingRow(listing, { isInsert = false } = {}) {
  const category1 = listing.category1 || PT_TO_CAT1[listing.propertyType || ''] || '';
  const category2 = listing.category2 || PT_TO_CAT2[listing.propertyType || ''] || '';
  const propertyType = listing.propertyType || derivePropertyType(category1, category2) || listing.type || '';
  const imageUrls = asArray(listing.imageUrls);
  const stickers = normalizePromotionStickers(listing);
  const publicAddress = getPublicAddress(listing);
  const mapAddress = getMapSearchAddress(listing);
  const privateDetailAddress = getPrivateDetailAddress(listing);
  const verifiedDate = getListingVerificationDateKey();
  const data = { ...listing, publicAddress, mapAddress, privateDetailAddress, category1, category2, propertyType, imageUrls, stickers, lastVerifiedAt: verifiedDate, last_verified_at: verifiedDate };
  delete data.id;
  delete data.createdAt;
  delete data.updatedAt;
  delete data.isRecommended;
  delete data.is_recommended;
  delete data.isUrgent;
  delete data.is_urgent;
  delete data.promotionStickers;
  delete data.promotion_stickers;
  delete data.badges;
  delete data.tags;
  delete data.labels;

  // resource_id는 UUID 타입이므로 UUID 형식인 경우만 사용
  const _isUuid = v => v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  const _resourceId = listing.resource_id || listing.resourceId || null;

  const row = cleanObject({
    type: listing.type || propertyType || category1 || null,
    title: listing.title || null,
    address: mapAddress || null,
    status: listing.status || null,
    description: listing.description || listing.detailDescription || null,
    resource_id: _isUuid(_resourceId) ? _resourceId : null,
    is_public: listing.is_public === undefined ? true : listing.is_public === true || listing.is_public === 'true',
    display_address: publicAddress || null,
    category1: category1 || null,
    category2: category2 || null,
    deal_type: listing.dealType || listing.deal_type || null,
    sale_price: listing.salePrice === undefined ? null : String(listing.salePrice),
    deposit: listing.deposit === undefined ? null : String(listing.deposit),
    monthly_rent: listing.monthlyRent === undefined ? null : String(listing.monthlyRent),
    area_m2: asNumberOrNull(listing.areaM2 ?? listing.area),
    area_py: asNumberOrNull(listing.areaPy),
    floor_info: listing.floorInfo || listing.floor || null,
    zoning: listing.zoning || listing.zoningArea || null,
    detail_description: listing.detailDescription || listing.description || null,
    stickers,
    image_urls: imageUrls,
    last_verified_at: verifiedDate,
    pin_slot: Number(listing.pinSlot ?? listing.pin_slot ?? 0),
    data,
  });

  if (isInsert) {
    row.id = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    row.created_at = new Date().toISOString();
  }
  return row;
}

function toSupabasePartialListingRow(listing) {
  const row = {};
  if ('type' in listing || 'propertyType' in listing) row.type = listing.type || listing.propertyType || null;
  if ('title' in listing) row.title = listing.title || null;
  if ('address' in listing || 'mapAddress' in listing || 'map_address' in listing || 'roadAddress' in listing || 'jibunAddress' in listing || 'publicAddress' in listing) {
    row.address = getMapSearchAddress(listing) || null;
  }
  if ('status' in listing) row.status = listing.status || null;
  if ('description' in listing || 'detailDescription' in listing) row.description = listing.description || listing.detailDescription || null;
  if ('resource_id' in listing || 'resourceId' in listing || 'property_number' in listing || 'listingNo' in listing) {
    row.resource_id = listing.resource_id || listing.resourceId || listing.property_number || listing.listingNo || null;
  }
  if ('is_public' in listing) row.is_public = listing.is_public === true || listing.is_public === 'true';
  if ('displayAddress' in listing || 'display_address' in listing || 'publicAddress' in listing || 'public_address' in listing) {
    row.display_address = getPublicAddress(listing) || null;
  }
  if ('category1' in listing) row.category1 = listing.category1 || null;
  if ('category2' in listing) row.category2 = listing.category2 || null;
  if ('dealType' in listing || 'deal_type' in listing) row.deal_type = listing.dealType || listing.deal_type || null;
  if ('salePrice' in listing) row.sale_price = listing.salePrice === undefined ? null : String(listing.salePrice);
  if ('deposit' in listing) row.deposit = listing.deposit === undefined ? null : String(listing.deposit);
  if ('monthlyRent' in listing) row.monthly_rent = listing.monthlyRent === undefined ? null : String(listing.monthlyRent);
  if ('areaM2' in listing || 'area' in listing) row.area_m2 = asNumberOrNull(listing.areaM2 ?? listing.area);
  if ('areaPy' in listing) row.area_py = asNumberOrNull(listing.areaPy);
  if ('floorInfo' in listing || 'floor' in listing) row.floor_info = listing.floorInfo || listing.floor || null;
  if ('zoning' in listing || 'zoningArea' in listing) row.zoning = listing.zoning || listing.zoningArea || null;
  if ('parkingCount' in listing || 'parking_count' in listing || 'parking' in listing) {
    row.parking_count = listing.parkingCount || listing.parking_count || listing.parking || null;
  }
  if ('detailDescription' in listing) row.detail_description = listing.detailDescription || null;
  if ('stickers' in listing) row.stickers = normalizePromotionStickers(listing);
  if ('imageUrls' in listing) row.image_urls = asArray(listing.imageUrls);
  if ('lastVerifiedAt' in listing || 'last_verified_at' in listing) {
    row.last_verified_at = listing.lastVerifiedAt || listing.last_verified_at || null;
  }
  if ('pinSlot' in listing || 'pin_slot' in listing) row.pin_slot = Number(listing.pinSlot ?? listing.pin_slot ?? 0);
  return row;
}

async function readListingsFromSupabase({ publicOnly = false } = {}) {
  const { supabase } = await _supabaseCfg();
  let query = supabase
    .from(SUPABASE_LISTINGS_TABLE)
    .select('*')
    .order('created_at', { ascending: false });
  if (publicOnly) query = query.eq('is_public', true);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(normalizeSupabaseListing);
}

// 공개 목록(listings.html) 전용 — public_listings 뷰에서 공개 컬럼만 명시적으로 조회한다.
// 뷰가 이미 is_public=true 행만 노출하므로 별도 필터가 필요 없다.
async function readPublicListingsFromSupabase() {
  const { supabase } = await _supabaseCfg();
  const { data, error } = await supabase
    .from(SUPABASE_PUBLIC_LISTINGS_VIEW)
    .select(PUBLIC_LISTING_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(normalizeSupabaseListing);
}

const getKoreaDateKey = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch (_) {
    const kst = new Date(Date.now() + (9 * 60 * 60 * 1000));
    return kst.toISOString().slice(0, 10);
  }
};

const normalizeVisitorStats = (data) => {
  const row = Array.isArray(data) ? data[0] : data;
  return {
    today: Number(row?.today_count ?? row?.today ?? row?.count ?? 0) || 0,
    total: Number(row?.total_count ?? row?.total ?? row?.count ?? 0) || 0
  };
};

async function incrementVisitorCountInSupabase() {
  const { supabase } = await _supabaseCfg();
  const today = getKoreaDateKey();

  try {
    const { data, error } = await supabase.rpc('increment_visitor_count', { p_date: today });
    if (error) throw error;
    return normalizeVisitorStats(data);
  } catch (rpcError) {
    console.warn('Visitor RPC unavailable, falling back to client update:', rpcError);
  }

  const { data: existing, error: readError } = await supabase
    .from(SUPABASE_VISITORS_TABLE)
    .select('id,date,count')
    .eq('date', today)
    .maybeSingle();
  if (readError) throw readError;

  if (existing) {
    const nextCount = (Number(existing.count) || 0) + 1;
    const { error } = await supabase
      .from(SUPABASE_VISITORS_TABLE)
      .update({ count: nextCount })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from(SUPABASE_VISITORS_TABLE)
      .insert({ date: today, count: 1 });
    if (error) throw error;
  }

  const { data: rows, error: totalError } = await supabase
    .from(SUPABASE_VISITORS_TABLE)
    .select('date,count');
  if (totalError) throw totalError;

  const list = rows || [];
  return {
    today: Number(list.find(row => row.date === today)?.count || 0),
    total: list.reduce((sum, row) => sum + (Number(row.count) || 0), 0)
  };
}

const setupVisitorCounter = async () => {
  const box = document.getElementById('visitorCounter');
  if (!box) return;
  const todayEl = document.getElementById('visitorTodayCount');
  const totalEl = document.getElementById('visitorTotalCount');

  try {
    const stats = await incrementVisitorCountInSupabase();
    if (todayEl) todayEl.textContent = Number(stats.today).toLocaleString('ko-KR');
    if (totalEl) totalEl.textContent = Number(stats.total).toLocaleString('ko-KR');
    box.classList.remove('is-loading');
  } catch (err) {
    console.error('Visitor counter error:', err);
    box.classList.add('is-error');
    if (todayEl) todayEl.textContent = '-';
    if (totalEl) totalEl.textContent = '-';
  }
};

async function getListingFromSupabase(id) {
  const { supabase } = await _supabaseCfg();
  const { data, error } = await supabase
    .from(SUPABASE_LISTINGS_TABLE)
    .select('*')
    .eq('id', id)
    .single();
  if (error) throw error;
  return normalizeSupabaseListing(data);
}

async function createListingInSupabase(listing) {
  const { supabase } = await _supabaseCfg();
  const { data, error } = await supabase
    .from(SUPABASE_LISTINGS_TABLE)
    .insert(toSupabaseListingRow(listing, { isInsert: true }))
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

async function updateListingInSupabase(id, data) {
  const { supabase } = await _supabaseCfg();
  const isFullListing = 'title' in data || 'address' in data || 'category1' in data || 'dealType' in data;
  const row = isFullListing ? toSupabaseListingRow(data) : toSupabasePartialListingRow(data);
  const { error } = await supabase
    .from(SUPABASE_LISTINGS_TABLE)
    .update(row)
    .eq('id', id);
  if (error) throw error;
}

async function deleteListingFromSupabase(id) {
  const { supabase } = await _supabaseCfg();
  const { error } = await supabase
    .from(SUPABASE_LISTINGS_TABLE)
    .delete()
    .eq('id', id);
  if (error) throw error;
}

const formatPrice   = (n) => Number(n).toLocaleString('ko-KR');

// Google Drive 파일 ID 추출
const _driveFileId = (str) => {
  // /file/d/파일ID/view 형태
  const m1 = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  // ?id=파일ID 또는 &id=파일ID 형태
  const m2 = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return null;
};

// URL이 <img src>에서 직접 표시 가능한 이미지인지 판별
const isDisplayableUrl = (url) => {
  if (!url) return false;
  const str = String(url).trim();
  // Supabase Storage public URL
  if (str.includes('supabase.co/storage')) return true;
  // 일반 이미지 확장자 (쿼리스트링 포함 허용)
  if (/\.(jpe?g|png|webp|gif|bmp|svg)(\?|$)/i.test(str)) return true;
  // 일반 CDN (picsum, unsplash, googleusercontent 등)
  if (str.includes('picsum.photos') || str.includes('unsplash.com') || str.includes('googleusercontent.com')) return true;
  // Google Drive /file/d/.../view 는 직접 표시 불가 → 변환 필요
  if (str.includes('drive.google.com/file/d/')) return false;
  // drive.google.com 이지만 이미 thumbnail 형태인 경우
  if (str.includes('drive.google.com/thumbnail')) return true;
  return false;
};

// Google Drive 링크를 직접 표시 가능한 URL로 변환
// lh3.googleusercontent.com/d/파일ID 형식이 가장 안정적
const normalizeImageUrl = (url) => {
  if (!url) return '';
  const str = String(url).trim();
  if (!str.includes('drive.google.com')) return str;
  const fileId = _driveFileId(str);
  if (fileId) return `https://lh3.googleusercontent.com/d/${fileId}`;
  return str;
};

// 매물종류별 기본 샘플 이미지 (사진 없을 때 fallback)
const DEFAULT_IMAGES = {
  '공장창고':     'images/factory_recommend.png',
  '상가사무실':   'images/store_recommend.png',
  '토지':         'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
  '주거용':       'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80',
  '단독전원주택': 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?w=800&q=80',
  '건물빌딩':     'https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800&q=80',
};
const FALLBACK_IMAGE = 'images/hitop-logo-gold.png';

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
const getDefaultImageByCategory = (cat1) => hitopInfoCardUrl({category1:cat1});
if(typeof document!=='undefined'&&document.head){const s=document.createElement('style');s.textContent='img[src*="%ED%98%84%EC%9E%A5%20%EC%82%AC%EC%A7%84%20%EC%A4%80%EB%B9%84%20%EC%A4%91"]{object-fit:contain!important;background:#173a5b}';document.head.appendChild(s);}

// 이미지 URL 우선순위: imageUrls 배열 → imageUrl → thumbnail → 카테고리 기본 이미지
// Google Drive /file/d/...view 링크는 lh3.googleusercontent.com/d/파일ID 로 변환
const getThumbnail = (item) => {
  // imageUrls 가 배열이 아닌 경우(문자열 등) 방어 처리
  let urlArr = [];
  if (Array.isArray(item.imageUrls)) {
    urlArr = item.imageUrls;
  } else if (item.imageUrls && typeof item.imageUrls === 'string') {
    urlArr = [item.imageUrls];
  }

  const candidates = [...urlArr, item.imageUrl, item.thumbnail].filter(v => v && String(v).trim());

  let finalUrl = '';
  for (const raw of candidates) {
    const str = String(raw).trim();
    if (!str) continue;
    // Google Drive /file/d/.../view → lh3.googleusercontent.com 변환
    if (str.includes('drive.google.com')) {
      const fileId = _driveFileId(str);
      if (fileId) {
        finalUrl = `https://lh3.googleusercontent.com/d/${fileId}`;
        break;
      }
      // fileId 추출 실패 시 다음 후보로
      continue;
    }
    // 그 외 URL은 그대로 사용 (Supabase, 일반 이미지 등)
    finalUrl = str;
    break;
  }

  if (!finalUrl) finalUrl = item.is_public===true ? hitopInfoCardUrl(item) : getDefaultImageByCategory(getCategory1(item));

  // 디버그용 로그 — 이미지가 제대로 연결되는지 확인 후 제거 예정
  console.log('[getThumbnail]', {
    title: item.title,
    imageUrls: item.imageUrls,
    imageUrl: item.imageUrl,
    thumbnail: item.thumbnail,
    finalUrl,
  });

  return finalUrl;
};
const pickFirstText = (item = {}, fields = []) => {
  for (const field of fields) {
    const value = item[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
};

const getPublicAddress = (item = {}) => pickFirstText(item, [
  'publicAddress',
  'public_address',
  'displayAddress',
  'display_address',
  'address',
]);

const getMapSearchAddress = (item = {}) => pickFirstText(item, [
  'mapAddress',
  'map_address',
  'roadAddress',
  'road_address',
  'jibunAddress',
  'jibun_address',
  'address',
  'publicAddress',
  'public_address',
]);

const getPrivateDetailAddress = (item = {}) => pickFirstText(item, [
  'privateDetailAddress',
  'private_detail_address',
  'detailAddress',
  'detail_address',
]);

const getDisplayAddress = (item = {}) => getPublicAddress(item);
const getAdminAddressSummary = (item = {}) => {
  const parts = [
    ['공개', getPublicAddress(item)],
    ['지도', getMapSearchAddress(item)],
    ['상세', getPrivateDetailAddress(item)],
  ].filter(([, value]) => value);
  return parts.length ? parts.map(([label, value]) => `${label}: ${value}`).join(' · ') : '-';
};
const getMainPrice  = (item) => item.deposit || item.salePrice || item.price || 0;

const getComparablePriceManwon = (item = {}) => {
  // 월세·임대 보증금은 원 단위로 저장되므로 만원으로 바꿔서 비교한다 (예: 30,000,000원 → 3,000만원)
  if (item.dealType === '월세' || item.dealType === '임대') return wonToManwon(item.deposit);
  const raw = getMainPrice(item);
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(String(raw).replace(/[,\s]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n >= 100000000 ? Math.round(n / 10000) : n;
};

const getComparableAreaPy = (item = {}) => {
  const positive = (...values) => values.map(v => Number(String(v ?? '').replace(/,/g, ''))).find(v => Number.isFinite(v) && v > 0) || null;
  const pair = (py, m2) => py || (m2 ? m2 / M2_PER_PY : null);
  const exclusive = pair(positive(item.exclusiveAreaPy), positive(item.exclusiveAreaM2, item.exclusiveArea, item.privateArea, item.areaExclusive));
  const category = [item.category1, item.category2, item.propertyType, item.type].filter(Boolean).join(' ');
  // 상가·사무실·주거: 분양/공급/계약면적 또는 의미가 불명확한 일반면적을 대체 사용하지 않는다.
  if (/상가|사무실|주거|아파트|오피스텔|빌라|주택/.test(category) && !/토지|공장|창고|건물|빌딩/.test(String(item.category1 || ''))) return exclusive;
  if (/토지|land/i.test(category)) return pair(positive(item.landAreaPy), positive(item.landAreaM2, item.landArea)) || pair(positive(item.areaPy), positive(item.areaM2, item.area));
  if (exclusive) return exclusive;
  return pair(positive(item.buildingAreaPy), positive(item.buildingAreaM2, item.buildingArea)) || pair(positive(item.areaPy), positive(item.areaM2, item.area)) || pair(positive(item.landAreaPy), positive(item.landAreaM2, item.landArea));
};

const getDealBadgeHTML = (dealType) => {
  if (!dealType) return '';
  const classMap = {
    '매매': 'deal-badge-mae',
    '임대': 'deal-badge-im',
    '전세': 'deal-badge-jeon',
    '월세': 'deal-badge-wol',
    '분양': 'deal-badge-bun'
  };
  const cls = classMap[dealType] || 'deal-badge-etc';
  return `<span class="deal-badge ${cls}">${dealType}</span>`;
};

// 만원 단위 숫자를 한국어 가격 문자열로 변환 (예: 15000 → "1억 5,000만원")
const toKoreanPrice = (wanwon) => {
  const n = Number(wanwon);
  if (!n || isNaN(n) || n <= 0) return '';
  const eok = Math.floor(n / 10000);
  const man = n % 10000;
  if (eok && man) return `${eok}억 ${man.toLocaleString('ko-KR')}만원`;
  if (eok) return `${eok}억원`;
  return `${n.toLocaleString('ko-KR')}만원`;
};

// 원(won) 단위 값을 만원 단위 정수로 변환 (10,000 이상이면 원 단위로 간주)
const wonToManwon = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).replace(/[,\s]/g, ''));
  if (isNaN(n) || n <= 0) return null;
  return n >= 10000 ? Math.round(n / 10000) : n;
};

// 모든 매물 카드·마커·패널에서 공통으로 사용하는 가격 표시 함수
//
// ★ 단위 저장 규칙
//   - salePrice / presalePrice / deposit(전세) / price
//       admin form parseKoreanMoney 경유 → 원 단위 가능
//       직접 입력 → 만원 단위 가능 (데이터 혼재)
//       → smartFmtBig(): 1억(100,000,000) 이상이면 원 단위 간주 → 만원 변환 후 toKoreanPrice
//                         1억 미만이면 만원 단위 간주 → toKoreanPrice 직접
//   - deposit(월세/임대) / monthlyRent : 항상 원 단위 → wonToManwon 후 표시
//
// 거래유형별 표시 예시
//   매매 14,000,000,000원  → "140억원"   (원 단위 저장)
//   매매      1,400,000만원 → "140억원"   (만원 단위 저장)
//   전세         23,000만원 → "2억 3,000만원"
//   월세  deposit:10,000,000 / monthlyRent:600,000 → "1,000/60만원"
//   없음                                           → "가격문의"
const formatPropertyPrice = (item) => {
  if (item.priceText) return item.priceText;

  // 매매가·전세가·분양가용 스마트 변환
  // 1억(100,000,000) 이상 → 원 단위로 간주해 만원 변환 후 toKoreanPrice
  // 1억 미만             → 만원 단위로 간주해 toKoreanPrice 직접 적용
  const fmtManwon = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(String(v).replace(/[,\s]/g, ''));
    if (isNaN(n) || n <= 0) return null;
    const mw = n >= 100000000 ? Math.round(n / 10000) : n;
    return toKoreanPrice(mw);
  };

  const deal = item.dealType || '';

  if (deal === '매매') {
    return fmtManwon(item.salePrice ?? item.price) || '가격문의';
  }
  if (deal === '전세') {
    return fmtManwon(item.deposit ?? item.price) || '가격문의';
  }
  if (deal === '월세' || deal === '임대') {
    // deposit·monthlyRent 는 원 단위 → wonToManwon 적용
    const dep  = wonToManwon(item.deposit);
    const rent = wonToManwon(item.monthlyRent ?? item.rent);
    // 보증금이 1억 이상이면 억 단위로 (예: 26,000 → "2억 6,000/2,600만원")
    const depShort = (mw) => toKoreanPrice(mw).replace(/만원$/, '').replace(/억원$/, '억');
    if (dep && rent) return `${depShort(dep)}/${rent.toLocaleString('ko-KR')}만원`;
    if (dep)  return toKoreanPrice(dep);
    if (rent) return `${rent.toLocaleString('ko-KR')}만원`;
    return fmtManwon(item.price) || '가격문의';
  }
  if (deal === '분양') {
    return fmtManwon(item.presalePrice ?? item.salePrice) || '가격문의';
  }
  return fmtManwon(item.salePrice ?? item.deposit ?? item.price) || '가격문의';
};

// 하위 호환 별칭 (기존 코드에서 formatCardPrice 직접 참조가 남아 있을 경우 대비)
const formatCardPrice = formatPropertyPrice;

// 매물 목록 카드용 가격 HTML — 월세·임대는 "보증금 3,000 / 월 175만원"처럼 뜻이 보이게 표시
const getCardPriceHTML = (item = {}) => {
  const text = formatPropertyPrice(item);
  const monthly = item.dealType === '월세' || item.dealType === '임대';
  const parts = monthly ? text.split('/') : [];
  if (parts.length !== 2) return escapeHTML(text);
  return `<span class="price-unit">보증금</span> ${escapeHTML(parts[0].trim())} <span class="price-unit">/ 월</span> ${escapeHTML(parts[1].trim())}`;
};

// ── 매물 검색어 매칭 ──
// "운정"처럼 주소에 적히지 않는 생활권 이름은 해당 법정동으로 넓혀서 찾는다.
const SEARCH_AREA_ALIASES = {
  '운정': ['와동동', '목동동', '야당동', '동패동', '다율동', '당하동', '교하동'],
};
SEARCH_AREA_ALIASES['운정신도시'] = SEARCH_AREA_ALIASES['운정'];
SEARCH_AREA_ALIASES['파주운정'] = SEARCH_AREA_ALIASES['운정'];
const listingMatchesKeyword = (item, keyword) => {
  const words = String(keyword || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (!words.length) return true;
  const address = getPublicAddress(item).toLowerCase();
  const deal = item.dealType || '';
  const text = [
    item.title, address, item.detailDescription, getPropertyTypeLabel(item), getCategory2(item),
    deal, deal === '월세' ? '임대' : '', getShortListingNo(item),
  ].filter(Boolean).join(' ').toLowerCase();
  // 띄어쓴 단어는 모두 들어맞아야 한다 (예: "운정 상가")
  return words.every(word => text.includes(word)
    || (SEARCH_AREA_ALIASES[word] || []).some(dong => address.includes(dong)));
};

// 카드용 면적 HTML — 샘플 카드와 동일한 lp-area-highlight 스타일 사용
const getCardAreaHTML = (item) => {
  const cat1 = getCategory1(item);
  const fmtA = formatAreaPair;
  const lbl = (tag, str, extra) =>
    str ? `<span class="lp-area-highlight"><span class="lp-area-lbl">${tag}</span> <strong class="lp-area-val">${str}</strong></span>${extra ? ` <span class="lp-area-extra">· ${extra}</span>` : ''}` : '';

  if (cat1 === '공장창고') {
    const s = fmtA(item.buildingAreaM2 ?? item.buildingArea, item.buildingAreaPy);
    const e = (item.landAreaM2 ?? item.landArea) ? `대지 ${formatAreaNumber(item.landAreaM2 ?? item.landArea)}㎡` : '';
    return lbl('건축', s, e);
  }
  if (cat1 === '상가사무실') {
    const es = fmtA(item.exclusiveAreaM2 ?? item.exclusiveArea, item.exclusiveAreaPy);
    const ss = fmtA(item.supplyAreaM2 ?? item.contractArea, item.supplyAreaPy);
    // 카드 폭에 맞게: 전용은 ㎡/평, 공급은 평만 (전체 면적은 상세 팝업에서 확인)
    const sp = (item.supplyAreaPy ?? ((item.supplyAreaM2 ?? item.contractArea) ? Number(item.supplyAreaM2 ?? item.contractArea) / 3.305785 : null));
    const ssShort = sp ? `공급 ${formatAreaNumber(sp)}평` : '';
    return es ? lbl('전용', es, ssShort) : '';
  }
  if (cat1 === '토지') {
    const s = fmtA(item.areaM2 ?? item.landArea ?? item.area, item.areaPy);
    return lbl('토지', s, item.zoningArea || '');
  }
  if (cat1 === '주거용') {
    const s = fmtA(item.exclusiveAreaM2 ?? item.exclusiveArea, item.exclusiveAreaPy);
    return lbl('전용', s, item.floorInfo || item.floor || '');
  }
  if (cat1 === '단독전원주택' || cat1 === '건물빌딩') {
    const s = fmtA(item.buildingAreaM2 ?? item.buildingArea ?? item.area, item.buildingAreaPy ?? item.areaPy);
    const e = (item.landAreaM2 ?? item.landArea) ? `대지 ${formatAreaNumber(item.landAreaM2 ?? item.landArea)}㎡` : '';
    return lbl('건물', s, e);
  }
  // 폴백: 어떤 면적이든 있으면 표시
  const sqm = item.areaM2 ?? item.area ?? item.exclusiveArea ?? item.buildingArea ?? item.landArea;
  const py  = item.areaPy ?? item.exclusiveAreaPy ?? item.buildingAreaPy;
  const s   = fmtA(sqm, py);
  return s ? `<span class="lp-area-highlight"><strong class="lp-area-val">${s}</strong></span>` : '';
};

const m2ToPy = (sqm) => {
  const n = Number(sqm);
  if (!n || isNaN(n) || n <= 0) return '';
  return String(Math.round(n / 3.305785));
};
const pyToM2 = (py) => {
  const n = Number(py);
  if (!n || isNaN(n) || n <= 0) return '';
  return (n * 3.305785).toFixed(2);
};

// 신형 매물번호: YYMMDD-N (예: 250521-1)
const getNextPropertyNumber = () => {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yy}${mm}${dd}-${hh}${mi}${ss}`;
};

// 구형 호환 (admin-register.html 에서 여전히 사용)
const getNextListingNo = () => getNextPropertyNumber();

// ─────────────────────────────────────────────
// 라이트박스
// ─────────────────────────────────────────────
let lightboxImages = [];
let lightboxIdx    = 0;

const openLightbox = (images, idx) => {
  lightboxImages = images; lightboxIdx = idx;
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  document.getElementById('lightboxImg').src = images[idx];
  lb.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
};
const closeLightbox = () => {
  document.getElementById('lightbox')?.classList.add('hidden');
  document.body.style.overflow = '';
};
const lightboxNav = (dir) => {
  if (!lightboxImages.length) return;
  lightboxIdx = (lightboxIdx + dir + lightboxImages.length) % lightboxImages.length;
  document.getElementById('lightboxImg').src = lightboxImages[lightboxIdx];
  document.querySelectorAll('.modal-thumb').forEach((t,i) => t.classList.toggle('active', i === lightboxIdx));
  const mainImg = document.getElementById('modalMainImg');
  if (mainImg) { mainImg.src = lightboxImages[lightboxIdx]; mainImg.dataset.index = lightboxIdx; }
};

// ── 전문관별 SEO 대표 키워드 (매물 상세 모달 사진 하단 캡션 + listing-detail.html meta keywords 공용) ──
const SEO_KEYWORD_POOLS = {
  '공장창고': ['파주공장창고매매', '파주공장창고임대', '파주공장매매', '파주창고매매', '파주공장임대', '파주창고임대', '파주공장창고전문부동산', '일산공장창고', '파주물류창고임대', '파주공장부지매매'],
  '상가사무실': ['운정상가임대', '운정상가매매', '파주상가임대', '파주상가매매', '파주사무실임대', '운정사무실임대', '운정역상가', '운정중심상업지구상가', '파주상가사무실', '파주상가사무실전문부동산'],
  '토지': ['파주토지매매', '파주땅매매', '파주공장부지매매', '파주창고부지매매', '파주개발부지', '파주투자토지', '파주야적장부지', '파주계획관리지역토지', '파주공장용지', '파주토지전문부동산'],
  '주거용': ['운정아파트전세', '운정아파트매매', '파주아파트전세', '파주아파트매매', '운정오피스텔월세', '운정오피스텔전세', '운정역오피스텔', '힐스테이트더운정', '파주단독주택매매', '파주단독택지'],
  '건물빌딩': ['파주건물매매', '파주빌딩매매', '운정건물매매', '운정빌딩매매', '파주근린생활시설매매', '파주상가주택매매', '파주꼬마빌딩매매', '파주건물임대', '파주빌딩임대', '파주건물빌딩전문부동산'],
};

/* category1/category2/type/propertyType 등 여러 필드에 값이 섞여 있을 수 있어
   정규화된 getCategory1() 결과를 우선 쓰되, 혹시 정확히 매칭되지 않는 레거시 값을 대비해
   원본 필드들도 문자열 포함(includes) 방식으로 한 번 더 안전하게 훑는다. */
const resolveSeoKeywordCategory = (item = {}) => {
  const cat1 = String(getCategory1(item) || '');
  // 상가주택·다가구주택은 category1이 건물빌딩이어도 "주거용" 이관 대상이므로 먼저 확인한다.
  const cat2 = String(getCategory2(item) || '');
  if (cat1.includes('건물') || cat1.includes('빌딩')) {
    if (cat2.includes('상가주택') || cat2.includes('다가구주택')) return '주거용';
    return '건물빌딩';
  }
  if (cat1.includes('공장') || cat1.includes('창고')) return '공장창고';
  if (cat1.includes('상가') || cat1.includes('사무실')) return '상가사무실';
  if (cat1.includes('토지')) return '토지';
  if (cat1.includes('주거') || cat1.includes('아파트') || cat1.includes('오피스텔')) return '주거용';

  const raw = [item.category1, item.category2, item.type, item.propertyType, item.property_type]
    .map(v => String(v || '')).join(' ');
  if (raw.includes('상가주택') || raw.includes('다가구주택')) return '주거용';
  if (raw.includes('건물') || raw.includes('빌딩')) return '건물빌딩';
  if (raw.includes('공장') || raw.includes('창고')) return '공장창고';
  if (raw.includes('상가') || raw.includes('사무실')) return '상가사무실';
  if (raw.includes('토지')) return '토지';
  if (raw.includes('아파트') || raw.includes('오피스텔') || raw.includes('주거') || raw.includes('단독주택')) return '주거용';
  return null;
};

/* count 생략 시 전체 10개(meta keywords용), 지정 시 앞에서부터 그만큼(화면 캡션용) 반환 */
/* 매물 소재지가 파주 밖(고양·연천 등)이면 "파주…/운정…" 키워드를 그 지역명으로 바꾼다.
   주소에 시·군 이름이 없으면(예: "파주읍 봉암리") 파주 매물로 보고 그대로 둔다.
   scripts/build-listing-pages.mjs의 regionalizeKeywords()와 같은 규칙. */
const regionalizeSeoKeywords = (pool, item = {}) => {
  const address = [item.displayAddress, item.publicAddress, item.address].find(v => v && String(v).trim()) || '';
  const m = String(address).match(/([가-힣]{1,4})(?:시|군)(?=\s|$)/);
  const city = m ? m[1] : '';
  if (!city || city === '파주') return pool;
  const out = [];
  pool.forEach(kw => {
    if (/더운정$/.test(kw)) return; // 특정 단지명은 다른 지역 매물에 붙이지 않는다
    const next = kw.replace(/^(파주|운정)/, city);
    if (!out.includes(next)) out.push(next);
  });
  return out;
};

const getSeoKeywords = (item, count) => {
  const cat = resolveSeoKeywordCategory(item);
  const pool = regionalizeSeoKeywords(SEO_KEYWORD_POOLS[cat] || [], item);
  return count ? pool.slice(0, count) : pool.slice();
};

// ── 매물 상세 모달 ──
const ensureListingActionButton = (host, item, className = 'listing-favorite-btn') => {
  if (!host || !item?.id || host.querySelector('[data-favorite-id]')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.dataset.favoriteId = String(item.id);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const active = toggleFavoriteListing(item.id);
    refreshFavoriteButtons();
    showSiteToast(active ? '찜한 매물에 담았습니다.' : '찜한 매물에서 뺐습니다.');
  });
  host.appendChild(btn);
  refreshFavoriteButtons();
};

const ensureModalActionButtons = (item = {}) => {
  const contact = document.querySelector('#listingModal .modal-contact');
  if (!contact) return;
  // 찜하기·카톡상담·문의 남기기 버튼은 쓰지 않음
  document.getElementById('modalFavoriteBtn')?.remove();
  document.getElementById('modalInquiryJump')?.remove();
  contact.querySelector('.modal-kakao-btn')?.remove();
  // 큰 버튼: 전화문의 + 매물상담
  let consultBtn = document.getElementById('modalConsultBtn');
  if (!consultBtn) {
    consultBtn = document.createElement('button');
    consultBtn.id = 'modalConsultBtn';
    consultBtn.type = 'button';
    consultBtn.className = 'modal-consult-btn';
    consultBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/><path d="M8.5 11h7M8.5 14.5h4"/></svg>매물상담';
    contact.querySelector('.modal-tel')?.insertAdjacentElement('afterend', consultBtn);
  }
  const tel = contact.querySelector('.modal-tel');
  if (tel && !tel.dataset.iconed) {
    tel.dataset.iconed = '1';
    tel.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24 11.47 11.47 0 003.58.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11.47 11.47 0 00.57 3.58 1 1 0 01-.25 1.01l-2.2 2.2z"/></svg>전화문의';
  }
  // 매물상담 → 홈페이지 상담 페이지(텔레그램 자동 알림)로 이동, 매물 정보 자동 입력
  consultBtn.onclick = () => {
    const _no = getShortListingNo(item);
    const listingTitle = [_no ? `No.${_no}` : '', item.title || ''].filter(Boolean).join(' ') || '매물';
    const cat = String(getCategory1(item) || '');
    const q = new URLSearchParams({ listing: listingTitle, cat });
    location.href = `/write-consult.html?${q.toString()}`;
  };
  // 작은 도구 버튼 줄: 프린트 · 링크복사 · 공유
  let tools = document.getElementById('modalTools');
  if (!tools) {
    tools = document.createElement('div');
    tools.id = 'modalTools';
    tools.className = 'modal-tools';
    contact.insertAdjacentElement('afterend', tools);
  }
  const ICON = {
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>'
  };
  const printBtn = document.getElementById('modalPrintBtn');
  const copyBtn = document.getElementById('modalCopyLinkBtn');
  let shareBtn = document.getElementById('modalShareBtn');
  if (!shareBtn) {
    shareBtn = document.createElement('button');
    shareBtn.id = 'modalShareBtn';
    shareBtn.type = 'button';
  }
  shareBtn.onclick = () => shareListing(item);
  [[printBtn, 'print', '프린트'], [copyBtn, 'link', '링크복사'], [shareBtn, 'share', '공유']].forEach(([btn, ic, label]) => {
    if (!btn) return;
    btn.className = 'modal-tool-btn' + (btn.id === 'modalPrintBtn' ? ' modal-print-btn' : '');
    btn.innerHTML = ICON[ic] + `<span>${label}</span>`;
    btn.setAttribute('aria-label', label); btn.title = label;
    tools.appendChild(btn);
  });
  // 매물 위치 지도는 표시하지 않음
  const mapWrap = document.getElementById('modalBodyMapWrap');
  if (mapWrap) mapWrap.classList.add('is-off');
};

// 상세 팝업 사진: 뒤 배경을 같은 사진으로 흐리게 채우고, 사진 순번(1/5)을 표시
const hitopModalPhotoDecor = () => {
  const wrap = document.querySelector('#listingModal .modal-main-img');
  const img = document.getElementById('modalMainImg');
  if (!wrap || !img) return;
  const thumbs = () => [...document.querySelectorAll('#modalThumbs img')];
  let badge = wrap.querySelector('.modal-photo-count');
  if (!badge) { badge = document.createElement('span'); badge.className = 'modal-photo-count'; wrap.appendChild(badge); }
  const sync = () => {
    if (img.src) wrap.style.setProperty('--m-bg', `url("${img.src.replace(/"/g, '%22')}")`);
    const list = thumbs();
    const idx = Math.max(0, list.findIndex(t => t.src === img.src || t.classList.contains('active')));
    badge.textContent = list.length > 1 ? `${idx + 1} / ${list.length}` : '';
    badge.style.display = list.length > 1 ? '' : 'none';
  };
  if (!img.dataset.decorBound) {
    img.dataset.decorBound = '1';
    new MutationObserver(sync).observe(img, { attributes: true, attributeFilter: ['src'] });
  }
  sync();
};

const renderInlineConsultForm = (item = {}) => {
  const side = document.querySelector('#listingModal .modal-col-side');
  if (!side) return;
  let box = document.getElementById('modalInlineConsult');
  if (!box) {
    box = document.createElement('div');
    box.id = 'modalInlineConsult';
    box.className = 'modal-inline-consult';
    side.appendChild(box);
  }
  box.innerHTML = `
    <form id="modalConsultForm" class="modal-consult-form">
      <strong>매물상담</strong><span class="mcf-sub">남겨주시면 확인 후 바로 연락드립니다</span>
      <div class="modal-consult-grid">
        <input id="modalConsultName" type="text" placeholder="이름" autocomplete="name" />
        <input id="modalConsultPhone" type="tel" placeholder="연락처" autocomplete="tel" />
      </div>
      <textarea id="modalConsultMessage" rows="3" placeholder="문의 내용을 남겨주세요."></textarea>
      <button type="submit">매물상담 보내기</button>
    </form>
  `;
  box.querySelector('#modalConsultForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = box.querySelector('#modalConsultName')?.value.trim();
    const phone = box.querySelector('#modalConsultPhone')?.value.trim();
    const message = box.querySelector('#modalConsultMessage')?.value.trim();
    if (!name || !phone) {
      showSiteToast('이름과 연락처를 입력해주세요.');
      return;
    }
    try {
      const { supabase } = await _supabaseCfg();
      const _no = getShortListingNo(item);
      const listingTitle = [_no ? `No.${_no}` : '', item.title || ''].filter(Boolean).join(' ') || '매물';
      const { error } = await supabase.from('consultations').insert({
        inquiry_type: '매물문의',
        title: `매물문의 - ${listingTitle}`,
        name,
        phone,
        message: message || `${listingTitle} 상담을 요청합니다.`,
        listing_title: listingTitle,
        source: 'listings-sidebar',
        status: '접수',
      });
      if (error) throw error;
      trackHitopGenerateLead({
        lead_type: 'listing_consultation',
        listing_id: getListingPrintId(item)
      });
      e.target.reset();
      showSiteToast('매물상담이 접수되었습니다. 확인 후 연락드리겠습니다.');
    } catch (err) {
      console.error('Listing consultation failed:', err);
      showSiteToast('상담신청 저장에 실패했습니다.');
    }
  });
};

const openModal = (item) => {
  const modal = document.getElementById('listingModal');
  if (!modal) return;
  const analyticsListingId = getListingPrintId(item);
  modal.dataset.listingId = analyticsListingId;
  modal.querySelectorAll('a[href^="tel:"], a[href*="kakao.com"]').forEach(anchor => {
    anchor.dataset.listingId = analyticsListingId;
    anchor.dataset.buttonLocation = 'listing_modal';
  });
  const pt     = item.propertyType || '';
  const images = item.imageUrls || (item.imageUrl ? [item.imageUrl] : []);
  const _mCat1      = getCategory1(item);
  const _mCat2      = item.category2 || PT_TO_CAT2[pt] || PT_TO_CAT2[String(pt).toLowerCase()] || '';
  const isFactory   = _mCat1 === '공장창고';
  const isStoreType = _mCat1 === '상가사무실';
  const isBuildingType  = _mCat1 === '공장창고' || _mCat1 === '단독전원주택' || _mCat1 === '건물빌딩';
  const isExclusiveType = _mCat1 === '상가사무실' || _mCat1 === '주거용';
  const isLandType      = _mCat1 === '토지';

  // ── 헤더 ──
  document.getElementById('modalId').textContent = getShortListingNo(item);
  document.getElementById('modalTitle').textContent = item.title;

  // ── 뱃지 ──
  const modalBadgeEl = document.getElementById('modalBadge');
  if (modalBadgeEl) {
    const propClassMap = {
      // 신규 category1
      '공장창고': 'prop-factory', '상가사무실': 'prop-store',
      '토지': 'prop-land', '주거용': 'prop-officetel',
      '단독전원주택': 'prop-house', '건물빌딩': 'prop-store',
      // 레거시 propertyType
      '공장·창고': 'prop-factory',
      '상가': 'prop-store', '상가·빌딩': 'prop-store', '상가빌딩': 'prop-store',
      '오피스텔': 'prop-officetel', '힐스테이트더운정': 'prop-hillstate',
      '단독주택': 'prop-house', '단독·전원주택': 'prop-house',
    };
    const _badgeCat1 = _mCat1 || pt;
    const propCls = propClassMap[_badgeCat1] || propClassMap[pt] || 'prop-etc';
    const _badgeLabel = getPropertyTypeLabel(item);
    const promoHTML = getPromotionStickerHTML(item, 'modal-promo-sticker');
    modalBadgeEl.innerHTML = `<span class="modal-prop-badge ${propCls}">${_badgeLabel}</span>${getDealBadgeHTML(item.dealType)}${promoHTML}${getListingVerifiedBadgeHTML(item, 'modal-verified-badge')}`;
  }
  document.getElementById('modalAddress').textContent = getDisplayAddress(item);

  // ── 오른쪽 패널: 가격 표시 ──
  const cfg = PROPERTY_FIELDS[pt] || {};
  const priceFields = (cfg.priceConfig || {})[item.dealType] || [];
  const _isRentDeal = item.dealType === '월세' || item.dealType === '임대';
  const renderPriceVal = (f, val) => {
    if (!f.money) return val;
    const n = Number(String(val).replace(/[,\s]/g, ''));
    if (isNaN(n) || n <= 0) return String(val);
    // deposit·monthlyRent 가 월세/임대인 경우만 원 단위 → 만원 변환
    const isWonField = _isRentDeal && (f.key === 'deposit' || f.key === 'monthlyRent');
    if (isWonField) {
      const mw = wonToManwon(val);
      return mw != null ? toKoreanPrice(mw) : String(val);
    }
    // 그 외(매매가·분양가·전세보증금 등): 1억 이상이면 원 단위 간주 → 만원 변환
    const mw = n >= 100000000 ? Math.round(n / 10000) : n;
    return toKoreanPrice(mw);
  };
  let priceHTML = '';
  priceFields.forEach(f => {
    const val = item[f.key];
    if (!val && val !== 0) return;
    priceHTML += `<div class="modal-price-row"><span class="price-label">${f.label}</span><strong class="price-value">${renderPriceVal(f, val)}</strong></div>`;
  });
  if (!priceHTML) {
    priceHTML = `<div class="modal-price-row"><span class="price-label">${item.dealType}</span><strong class="price-value">${formatPropertyPrice(item)}</strong></div>`;
  }
  document.getElementById('modalPriceArea').innerHTML = priceHTML;

  // ── 면적 계산 헬퍼 ──
  const _calcArea = (m2val, pyval) => {
    const m2 = (m2val != null && m2val !== '') ? Number(m2val) : NaN;
    const py = (pyval != null && pyval !== '') ? Number(pyval) : NaN;
    const hasM2 = !isNaN(m2) && m2 > 0;
    const hasPy = !isNaN(py) && py > 0;
    if (!hasM2 && !hasPy) return null;
    return { m2: hasM2 ? m2 : py * M2_PER_PY, py: hasPy ? py : m2 / M2_PER_PY };
  };
  const _fmtM2 = v => Number(v).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const _fmtPy = v => Math.round(Number(v)).toLocaleString('ko-KR');

  // ── 면적정보 통합 (m2str/pystr 반환) ──
  const buildAreaInfo = () => {
    const parts = [];
    if (isBuildingType) {
      // 공장창고 / 단독전원주택 / 건물빌딩: 대지 + 건축 + 연
      const land  = _calcArea(item.landAreaM2  ?? item.landArea,    item.landAreaPy);
      const bldg  = _calcArea(item.buildingAreaM2 ?? item.buildingArea, item.buildingAreaPy);
      const total = _calcArea(item.totalFloorAreaM2 ?? item.totalArea, item.totalFloorAreaPy);
      if (land)  parts.push({ label: '대지', ...land });
      if (bldg)  parts.push({ label: '건축', ...bldg });
      if (total) parts.push({ label: '연',   ...total });
    } else if (isExclusiveType) {
      // 상가사무실 / 주거용: 전용 + 공급
      const excl = _calcArea(item.exclusiveAreaM2 ?? item.exclusiveArea, item.exclusiveAreaPy);
      const sup  = _calcArea(item.supplyAreaM2 ?? item.contractArea, item.supplyAreaPy);
      if (excl) parts.push({ label: '전용', ...excl });
      if (sup)  parts.push({ label: '공급', ...sup });
    } else if (isLandType) {
      // 토지: 토지면적
      const area = _calcArea(item.areaM2 ?? item.area, item.areaPy);
      if (area) parts.push({ label: '토지', ...area });
    } else {
      // 레거시 폴백
      const area = _calcArea(item.areaM2 ?? item.area, item.areaPy);
      if (area) parts.push({ label: '', ...area });
    }
    if (!parts.length) return null;
    const m2str = parts.map(p => p.label ? `${p.label} ${_fmtM2(p.m2)}㎡` : `${_fmtM2(p.m2)}㎡`).join(' / ');
    const pystr = parts.map(p => p.label ? `${p.label} ${_fmtPy(p.py)}평` : `${_fmtPy(p.py)}평`).join(' / ');
    const py2str = parts.map(p => p.label ? `${p.label} ${toPyeong(p.m2)}평` : `${toPyeong(p.m2)}평`).join(' / ');
    return { m2str, pystr, py2str, parts };
  };
  const areaInfo = buildAreaInfo();
  // 평당가 (매매만, 첫 면적 기준: 상가·주거=전용, 건물=대지, 토지=토지)
  try {
    const _pf = priceFields.find(f => f.money && item[f.key]);
    const _raw = _pf ? item[_pf.key] : (item.salePrice ?? item.price);
    const _parts = (areaInfo && areaInfo.parts) || [];
    const _p0 = _parts.find(x => x.label === '공급') || (isExclusiveType ? null : _parts[0]);
    if (item.dealType === '매매' && _raw && _p0 && _p0.py > 0) {
      const _n = Number(String(_raw).replace(/[,\s]/g, ''));
      const _mw = _n >= 100000000 ? _n / 10000 : _n;
      if (_mw > 0) {
        const _per = Math.round(_mw / _p0.py);
        const _lbl = _p0.label === '공급' ? '분양평당 기준' : (_p0.label ? `${_p0.label} 기준` : '');
        document.getElementById('modalPriceArea').insertAdjacentHTML('beforeend',
          `<div class="modal-ppy"><span>평당가${_lbl ? ' · ' + _lbl : ''}</span><b>${_per.toLocaleString('ko-KR')}만원</b></div>`);
      }
    }
  } catch (e) { /* 평당가 계산 실패 시 생략 */ }

  // ── 오른쪽 패널: 면적 하이라이트 ──
  const areaHlEl = document.getElementById('modalAreaHighlight');
  if (areaHlEl) {
    if (areaInfo) {
      const sideAreaM2 = isExclusiveType ? formatAreaSummaryM2(item) : (areaInfo.m2str || '-');
      const sideAreaPy = isExclusiveType ? formatAreaSummaryPy(item) : (areaInfo.py2str || areaInfo.pystr || '-');
      areaHlEl.innerHTML = `<div class="area-hl-row"><span class="area-hl-label">면적정보</span><div class="area-hl-control"><span class="area-hl-value">${sideAreaM2}</span>${sideAreaPy && sideAreaPy !== '-' ? `<span class="area-hl-py">${sideAreaPy}</span>` : ''}</div></div>`;
      areaHlEl.style.display = '';
    } else {
      areaHlEl.innerHTML = '<div class="area-hl-row"><span class="area-hl-label">면적정보</span><span class="area-hl-value">-</span></div>';
      areaHlEl.style.display = '';
    }
    const areaSummaryToggle = areaHlEl.querySelector('#modalAreaSummaryToggle');
    if (areaSummaryToggle) {
      areaSummaryToggle.addEventListener('click', () => {
        const span = areaHlEl.querySelector('.area-hl-value');
        if (!span) return;
        if (areaSummaryToggle.dataset.unit === 'm2') {
          span.textContent = span.dataset.py;
          areaSummaryToggle.textContent = '㎡';
          areaSummaryToggle.dataset.unit = 'py';
        } else {
          span.textContent = span.dataset.m2;
          areaSummaryToggle.textContent = '평';
          areaSummaryToggle.dataset.unit = 'm2';
        }
      });
    }
  }

  // ── 왼쪽 패널: 매물정보 표 (구조화된 고정 항목) ──
  // isWon=true  → 원 단위 값 (deposit·monthlyRent for 월세/임대): wonToManwon 변환 후 만원 표시
  // isWon=false → 만원 단위 값 (salePrice·전세deposit 등): toKoreanPrice 직접 변환
  const _fmtPrice = (val, isWon = false) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(String(val).replace(/[,\s]/g, ''));
    if (isNaN(n) || n <= 0) return String(val) || null;
    if (isWon) {
      const mw = wonToManwon(val);
      return mw != null ? toKoreanPrice(mw) : String(val);
    }
    const mw = n >= 100000000 ? Math.round(n / 10000) : n;
    return toKoreanPrice(mw);
  };

  const tableRows = [];
  const addRow = (label, value, cls) => {
    const v = (value !== null && value !== undefined && value !== '') ? String(value).trim() : null;
    if (v && v !== '-' && v !== '—') tableRows.push({ label, value: v, cls: cls || '' }); // 빈 값(-)은 숨김
  };
  const propertyTypeLabel = getPropertyTypeLabel(item);

  // 주소·금액·면적은 오른쪽 요약 박스에 크게 나오므로 표에서는 뺀다(중복 정리).
  addRow('매물종류', propertyTypeLabel);
  addRow('거래유형', item.dealType);

  // 가격 항목 (강조 스타일)
  // 월세/임대의 deposit·monthlyRent 는 원 단위 → isWon=true
  const dep  = _fmtPrice(item.deposit,                   _isRentDeal);
  const rent = _fmtPrice(item.monthlyRent ?? item.rent,  true);
  const sale = _fmtPrice(item.salePrice,                 false);
  const mgmt = item.managementFee;
  const prem = item.premium;
  void dep; void rent; void sale;
  if (mgmt) addRow('관리비', mgmt, 'info-price-row');
  if (prem) addRow('권리금', prem, 'info-price-row');

  // 면적정보 (토글 버튼 포함)
  let areaRowHTML = '';
  if (areaInfo) {
    areaRowHTML = `<tr class="info-area-row">
      <td class="info-label">면적정보</td>
      <td class="info-value">
        <span class="area-info-text" data-m2="${areaInfo.m2str}" data-py="${areaInfo.pystr}">${areaInfo.m2str}</span>
        <button type="button" class="area-unit-btn" data-unit="m2">평</button>
      </td>
    </tr>`;
  }

  const _isHome = /주거|주택|아파트|오피스텔/.test([item.category1, item.category2, item.propertyType].filter(Boolean).join(' '));
  addRow('지목',     item.landCategory);
  addRow('해당 층',  item.floorInfo   ?? item.floor);
  addRow('총 층수',  item.totalFloors);
  addRow('방향',     item.direction ? `${item.direction} (${_isHome ? '거실·안방' : '주된 출입구'} 기준)` : '');
  addRow('입주가능일', item.moveInDate);
  addRow('방 수',    item.roomCount);
  addRow('욕실·화장실 수', item.bathroomCount);
  addRow('용도지역', item.zoning      ?? item.zoningArea);
  addRow('주차대수', formatParkingCount(item.parkingCount ?? item.parkingSpaces ?? item.parking));
  addRow('사용승인일', item.approvalDate);
  const _regDate = item.createdAt ? String(item.createdAt).slice(0, 10).replace(/-/g, '.') : '';
  addRow('등록일', _regDate);

  let tableHTML = tableRows.map(r => {
    const isPrice = r.cls === 'info-price-row';
    return `<tr class="${r.cls}"><td class="info-label">${r.label}</td><td class="info-value${isPrice ? ' info-price-value' : ''}">${r.value}</td></tr>`;
  }).join('');

  // 면적 행은 주소~거래유형 뒤, 가격 뒤, 다른 항목 앞에 삽입
  // 가격 rows 다음, 층정보 앞에 삽입하기 위해 slice 전략 사용
  const priceEndIdx = tableRows.filter(r => r.cls === 'info-price-row').length;
  const fixedRows = tableRows.slice(0, 3).map(r => `<tr class="${r.cls}"><td class="info-label">${r.label}</td><td class="info-value">${r.value}</td></tr>`).join('');
  const priceRows = tableRows.slice(3, 3 + priceEndIdx).map(r => `<tr class="${r.cls}"><td class="info-label">${r.label}</td><td class="info-value info-price-value">${r.value}</td></tr>`).join('');
  const otherRows = tableRows.slice(3 + priceEndIdx).map(r => `<tr class="${r.cls}"><td class="info-label">${r.label}</td><td class="info-value">${r.value}</td></tr>`).join('');
  void areaRowHTML; void fixedRows; void priceRows; void otherRows;
  // 표는 순서대로 그대로 (면적은 오른쪽 박스에 ㎡·평 함께 표시)

  const infoTableEl = document.getElementById('modalInfoTable');
  if (infoTableEl) {
    infoTableEl.innerHTML = tableHTML;
    // 변동 가능 안내 (등록일 이후 조건 변경·거래 완료 가능)
    let noteEl = document.getElementById('modalChangeNote');
    if (!noteEl) {
      noteEl = document.createElement('p');
      noteEl.id = 'modalChangeNote';
      noteEl.className = 'modal-change-note';
      infoTableEl.insertAdjacentElement('afterend', noteEl);
    }
    noteEl.textContent = '등록일 이후 가격·조건이 바뀌었거나 거래가 완료되었을 수 있습니다. 방문 전 전화로 확인해 주세요.';
    infoTableEl.querySelectorAll('tr').forEach(row => {
      const labelEl = row.querySelector('.info-label');
      const valueEl = row.querySelector('.info-value');
      if (labelEl?.textContent?.trim() === '매물종류' && valueEl) {
        valueEl.textContent = propertyTypeLabel;
      }
    });
    infoTableEl.querySelectorAll('.area-unit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const span = btn.previousElementSibling;
        if (btn.dataset.unit === 'm2') {
          span.textContent = span.dataset.py;
          btn.textContent = '㎡'; btn.dataset.unit = 'py';
        } else {
          span.textContent = span.dataset.m2;
          btn.textContent = '평'; btn.dataset.unit = 'm2';
        }
      });
    });
  }

  // ── 매물설명 (공개 필드 detailDescription만 사용 — 내부메모는 절대 표시 안 함) ──
  const descEl = document.getElementById('modalDesc');
  if (descEl) {
    const descText = item.detailDescription || '';   // description/memo/note 는 내부메모이므로 제외
    const _lines = String(descText).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const _esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const _bullet = /^(✅|✔️|✔|☑️|☑|✓|■|□|●|○|◆|◇|▶|►|•|·|-|\*|\d+[.)])\s*/u;
    if (_lines.length) {
      descEl.style.whiteSpace = 'normal';
      descEl.innerHTML = _lines.map(l => _bullet.test(l)
        ? `<p class="md-li">${_esc(l.replace(_bullet, ''))}</p>`
        : `<p class="md-p">${_esc(l)}</p>`).join('');
    } else {
      descEl.style.whiteSpace = 'pre-line';
      descEl.textContent = '상세 설명 준비중입니다.';
    }
    const descSection = descEl.closest('.modal-desc-section');
    if (descSection) descSection.style.display = '';  // 항상 표시
  }

  const mainImg  = document.getElementById('modalMainImg');
  const thumbsEl = document.getElementById('modalThumbs');
  if (images.length > 0) {
    mainImg.src = normalizeImageUrl(images[0]); mainImg.dataset.index = 0;
    thumbsEl.innerHTML = images.map((url,i) =>
      `<img src="${normalizeImageUrl(url)}" class="modal-thumb${i===0?' active':''}" data-index="${i}" />`
    ).join('');
    thumbsEl.querySelectorAll('.modal-thumb').forEach(thumb => {
      thumb.addEventListener('click', () => {
        const idx = parseInt(thumb.dataset.index);
        mainImg.src = normalizeImageUrl(images[idx]); mainImg.dataset.index = idx;
        thumbsEl.querySelectorAll('.modal-thumb').forEach(t => t.classList.remove('active'));
        thumb.classList.add('active');
      });
    });
    mainImg.onclick = () => openLightbox(images.map(normalizeImageUrl), parseInt(mainImg.dataset.index));
  } else {
    // 이미지 없을 때: img 숨기고 안내 문구 표시
    mainImg.src = ''; mainImg.style.display = 'none'; mainImg.onclick = null;
    thumbsEl.innerHTML = '';
    const wrap = mainImg.closest('.modal-main-img');
    if (wrap && !wrap.querySelector('.modal-no-img')) {
      wrap.insertAdjacentHTML('beforeend',
        `<div class="modal-no-img" style="display:block;text-align:center"><img src="${escapeHTML(hitopInfoCardUrl(item))}" alt="매물 정보 카드 · 현장 사진 준비 중" style="max-width:100%;max-height:100%;object-fit:contain;display:block;margin:auto"><span>현장 사진 준비 중 · 실제 사진 아님</span></div>`
      );
    }
  }
  // 모달 열릴 때마다 이미지가 있으면 img 다시 표시
  if (images.length > 0) { mainImg.style.display = ''; mainImg.closest('.modal-main-img')?.querySelector('.modal-no-img')?.remove(); }

  // ── 사진 갤러리 하단 SEO 키워드 캡션 (전문관별 대표 키워드, listing-detail.html과 공용) ──
  // listing-detail.html은 이 openModal()을 그대로 재사용하므로 여기 한 곳만 고치면
  // listings.html/전문관 상세모달과 listing-detail.html 화면에 동일하게 반영된다.
  let seoKeywordsEl = document.getElementById('modalSeoKeywords');
  const infoCol = document.querySelector('#listingModal .modal-col-info') || document.querySelector('.modal-col-photo');
  if (!seoKeywordsEl && infoCol) {
    seoKeywordsEl = document.createElement('div');
    seoKeywordsEl.id = 'modalSeoKeywords';
    seoKeywordsEl.className = 'modal-seo-keywords';
  }
  if (seoKeywordsEl && infoCol && seoKeywordsEl.parentElement !== infoCol) infoCol.appendChild(seoKeywordsEl);
  if (seoKeywordsEl) {
    const seoKeywords = getSeoKeywords(item, 6);
    if (seoKeywords.length) {
      // 검색 노출용 키워드: 해시태그 형태로 깔끔하게 표시 + 사진 설명(alt)에도 넣음
      const _esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      seoKeywordsEl.innerHTML = `<span class="msk-h">관련 키워드</span>` + seoKeywords.map(k => `<span class="msk-tag">#${_esc(String(k).replace(/\s+/g, ''))}</span>`).join('');
      seoKeywordsEl.style.display = '';
      const _img = document.getElementById('modalMainImg');
      if (_img) _img.alt = [item.title || '매물사진', ...seoKeywords].join(' · ');
    } else {
      seoKeywordsEl.textContent = '';
      seoKeywordsEl.style.display = 'none';
    }
  }

  const printBtn = document.getElementById('modalPrintBtn');
  if (printBtn) {
    printBtn.dataset.id = getListingPrintId(item);
    printBtn.textContent = '⎙';
    printBtn.setAttribute('aria-label', '프린트');
    printBtn.title = '프린트';
  }
  const copyBtn = document.getElementById('modalCopyLinkBtn');
  if (copyBtn) {
    copyBtn.textContent = '🔗';
    copyBtn.setAttribute('aria-label', '링크복사');
    copyBtn.title = '링크복사';
    copyBtn.onclick = () => copyListingLink(item);
  }
  ensureModalActionButtons(item);
  document.getElementById('modalInlineConsult')?.remove(); // 하단 매물상담 폼은 쓰지 않음
  hitopModalPhotoDecor();

  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
};
const closeModal = () => {
  document.getElementById('listingModal')?.classList.add('hidden');
  document.body.style.overflow = '';
};

// ── 모바일 네비 ──
const setupMobileNav = () => {
  const toggle = document.querySelector('.nav-toggle');
  const menu   = document.querySelector('.nav-menu');
  if (!toggle || !menu) return;
  // 공개 페이지 공통 메뉴: 산업단지 바로 뒤에 공장·창고 분포 지도 링크를 둔다.
  if (!/^(admin|login|print-listing)/.test(location.pathname.split('/').pop()) && document.documentElement.dataset.office !== 'ktop') {
    const directLinks = Array.from(menu.children).filter(el => el.tagName === 'A');
    const parksLink = directLinks.find(el => /(?:^|\/)industrial-parks\.html$/.test(el.getAttribute('href') || ''));
    let mapLink = directLinks.find(el => /(?:^|\/)factory-map\.html(?:[?#].*)?$/.test(el.getAttribute('href') || ''));
    if (parksLink && !mapLink) {
      mapLink = document.createElement('a');
      mapLink.className = 'nav-factory-map';
      mapLink.href = '/factory-map.html';
      mapLink.textContent = '공장·창고 지도';
      parksLink.after(mapLink);
    }
    if (mapLink) {
      mapLink.classList.add('nav-factory-map');
      if (location.pathname === '/factory-map.html') {
        mapLink.setAttribute('aria-current', 'page');
        menu.querySelector('.nav-parent[aria-current="page"]')?.removeAttribute('aria-current');
      }
    }
  }
  toggle.addEventListener('click', () => menu.classList.toggle('open'));
};

// ── 백그라운드 관리자 인증 대기 ──
// 실제 Supabase Auth 세션 유무를 확인한다. listings 등 관리자 데이터 요청은 전부
// 이 함수를 통과해야만 진행되므로, 아래 requireAdminLogin()의 화면 표시 상태와
// 무관하게 이 함수가 진짜 권한 검사 역할을 한다.
const waitForAdminAuth = async () => {
  const { supabase } = await _supabaseCfg();
  const { data } = await supabase.auth.getSession();
  return !!data.session;
};
window.waitForAdminAuth = waitForAdminAuth;

// 이 앱의 유일한 관리자 계정 — Supabase Auth에 이미 등록되어 있음(hitop_realestate_diary/
// haitop-realty-system 등 같은 Supabase 프로젝트를 공유하는 다른 HITOP 앱과 동일 계정).
const ADMIN_EMAIL = 'hh720403@gmail.com';

const requireAdminLogin = () => {
  const overlay = document.getElementById('loginOverlay');
  const mainEl  = document.getElementById('adminMain');
  if (!overlay || !mainEl) return true;

  const showAdmin = () => {
    overlay.classList.add('hidden');
    mainEl.classList.remove('hidden');
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.style.display = 'inline-flex';
      logoutBtn.addEventListener('click', async () => {
        const { supabase } = await _supabaseCfg();
        await supabase.auth.signOut();
        sessionStorage.removeItem('hitopAdminLoggedIn');
        location.reload();
      }, { once: true });
    }
  };

  if (sessionStorage.getItem('hitopAdminLoggedIn') === 'true') {
    showAdmin();
    return true;
  }

  overlay.classList.remove('hidden');
  mainEl.classList.add('hidden');

  const loginBtn   = document.getElementById('loginBtn');
  const loginPw    = document.getElementById('loginPw');
  const loginError = document.getElementById('loginError');
  const doLogin = async () => {
    if (!loginPw) return;
    const password = loginPw.value;
    if (!password) return;
    loginError?.classList.add('hidden');
    if (loginBtn) loginBtn.disabled = true;
    const { supabase } = await _supabaseCfg();
    const { error } = await supabase.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
    if (loginBtn) loginBtn.disabled = false;
    if (!error) {
      sessionStorage.setItem('hitopAdminLoggedIn', 'true');
      location.reload();
      return;
    }
    loginError?.classList.remove('hidden');
    loginPw.value = '';
    loginPw.focus();
  };
  loginBtn?.addEventListener('click', doLogin);
  loginPw?.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  return false;
};

const priceInRange = (price, range) => {
  const p = Number(price);
  if (range==='under1') return p < 10000;
  if (range==='1to5')   return p >= 10000 && p < 50000;
  if (range==='5to10')  return p >= 50000 && p < 100000;
  if (range==='over10') return p >= 100000;
  return true;
};

// ─────────────────────────────────────────────
// listings.html — v3 (사이드바 | 지도+오버레이 | 추천+최신 패널)
// ─────────────────────────────────────────────
const setupListingsPage = () => {
  const filterForm = document.getElementById('filterForm');
  if (!filterForm) return;

  // ── 레거시 ?id= 상세보기 URL 정리 ──
  // listings.html?id=매물ID / factory-warehouse.html?id=매물ID 등으로 접속하면
  // 예전에는 모달을 자동으로 띄웠지만, 검색노출용 상세 URL을 listing-detail.html?id=
  // 하나로 통일하기 위해 모달을 열지 않고 즉시 그 주소로 리다이렉트한다.
  // listing-detail.html 자체는 data-page="listings"가 아니라 이 함수가 실행되지
  // 않지만, 방어적으로 한 번 더 경로를 확인한다.
  {
    const legacyId = new URLSearchParams(window.location.search).get('id');
    if (legacyId && !/listing-detail\.html$/.test(window.location.pathname)) {
      window.location.replace(getListingDetailUrl(legacyId));
      return;
    }
  }

  setupVisitorCounter();

  const CAT_LABELS = {
    '공장창고': '공장·창고',
    '상가사무실': '상가·사무실',
    '토지': '토지',
    '주거용': '주거용',
    '단독전원주택': '단독·전원주택',
    '건물빌딩': '건물·빌딩',
  };
  const SPECIALTY_TITLES = {
    '공장창고': '공장·창고 전문관',
    '상가사무실': '상가·사무실 전문관',
    '토지': '토지 전문관',
    '주거용': '주거용 전문관',
    '건물빌딩': '건물·빌딩 전문관',
  };
  const setSidebarSpecialtyTitle = (groupKey) => {
    const titleBar = document.getElementById('sidebarSpecialtyTitle');
    const titleText = document.getElementById('sidebarSpecialtyTitleText');
    if (!titleBar || !titleText) return;
    const title = SPECIALTY_TITLES[groupKey] || '파주 부동산 매물 검색';
    titleBar.hidden = false;
    titleText.textContent = title;
  };
  const flt = { cat: '', deal: '', kw: '', formCat: '', formDeal: '', minPrice: '', maxPrice: '', minAreaPy: '', maxAreaPy: '', sidebarMatch: null };

  // ── "매물 구분" 사이드바 — 고객용으로 재편성한 1차·2차구분 트리 ──
  // 매물관리 프로그램 category1/category2(getCategory1/getCategory2로 레거시 표기까지 정규화됨)를
  // 홈페이지 노출 구조로 매핑한다. DB 값은 변경하지 않고 필터 매칭 함수로만 재편성한다.
  //  - 토지 > 단독택지  = category1=토지 & category2=택지
  //  - 주거용 > 단독주택/전원주택 = category1=단독전원주택 & category2로 구분(레거시로 category2가 비어있으면 단독주택으로 처리)
  //  - 주거용 > 다가구주택/상가주택 = category1=건물빌딩 & category2가 각각 일치
  //  - 건물·빌딩 > 건물/빌딩 = category1=건물빌딩 & category2가 각각 일치 (다가구주택·상가주택은 주거용으로만 노출, 여기서는 제외)
  const LP_CATEGORY_TREE = [
    {
      key: '공장창고',
      match: (i) => getCategory1(i) === '공장창고',
      children: [
        { key: '공장', match: (i) => getCategory1(i) === '공장창고' && getCategory2(i) === '공장' },
        { key: '창고', match: (i) => getCategory1(i) === '공장창고' && getCategory2(i) === '창고' },
      ],
    },
    {
      key: '상가사무실',
      match: (i) => getCategory1(i) === '상가사무실',
      children: [
        { key: '상가',   match: (i) => getCategory1(i) === '상가사무실' && getCategory2(i) === '상가' },
        { key: '사무실', match: (i) => getCategory1(i) === '상가사무실' && getCategory2(i) === '사무실' },
      ],
    },
    {
      key: '토지',
      match: (i) => getCategory1(i) === '토지',
      children: [
        // 일반토지·시행부지·농지 등 택지를 뺀 토지는 손님 화면에서 모두 '토지'로 묶는다
        { key: '토지',     match: (i) => getCategory1(i) === '토지' && getCategory2(i) !== '택지' },
        { key: '단독택지', match: (i) => getCategory1(i) === '토지' && getCategory2(i) === '택지' },
      ],
    },
    {
      key: '주거용',
      match: (i) => {
        const c1 = getCategory1(i);
        if (c1 === '주거용' || c1 === '단독전원주택') return true;
        if (c1 === '건물빌딩') {
          const c2 = getCategory2(i);
          return c2 === '다가구주택' || c2 === '상가주택';
        }
        return false;
      },
      children: [
        { key: '아파트',     match: (i) => getCategory1(i) === '주거용' && getCategory2(i) === '아파트' },
        { key: '오피스텔',   match: (i) => getCategory1(i) === '주거용' && getCategory2(i) === '오피스텔' },
        { key: '단독주택',   match: (i) => getCategory1(i) === '단독전원주택' && getCategory2(i) !== '전원주택' },
        { key: '전원주택',   match: (i) => getCategory1(i) === '단독전원주택' && getCategory2(i) === '전원주택' },
        { key: '다가구주택', match: (i) => getCategory1(i) === '건물빌딩' && getCategory2(i) === '다가구주택' },
        { key: '상가주택',   match: (i) => getCategory1(i) === '건물빌딩' && getCategory2(i) === '상가주택' },
      ],
    },
    {
      key: '건물빌딩',
      // 다가구주택·상가주택은 "주거용"으로 이관되어 여기서는 제외(건물/빌딩/건물빌딩 등 순수 건물·빌딩 매물만)
      match: (i) => {
        if (getCategory1(i) !== '건물빌딩') return false;
        const c2 = getCategory2(i);
        return c2 !== '다가구주택' && c2 !== '상가주택';
      },
      children: [
        { key: '건물', match: (i) => getCategory1(i) === '건물빌딩' && getCategory2(i) === '건물' },
        { key: '빌딩', match: (i) => getCategory1(i) === '건물빌딩' && getCategory2(i) === '빌딩' },
      ],
    },
  ];
  // ?category= / data-default-category 초기 복원 시 CRM category1 값을 사이드바 그룹 키로 매핑
  const CAT1_TO_LP_GROUP = {
    '공장창고': '공장창고', '상가사무실': '상가사무실', '토지': '토지',
    '주거용': '주거용', '단독전원주택': '주거용', '건물빌딩': '건물빌딩',
  };
  let sortMode = 'date';
  let allPage  = 1;
  const ALL_SIZE = 15;
  let filtered = [];
  let _listings = [];

  // 돌아가기: 항상 Supabase 실제 추천매물로 재렌더링
  const restoreDefaultPanel = () => {
    const lpPanel = document.getElementById('lpPanel');
    if (lpPanel) lpPanel.classList.remove('cat-view-mode');
    document.querySelectorAll('.cat-card').forEach(card => card.classList.remove('active'));
    renderSpecialPanels(); // 샘플 HTML 복원 대신 실제 데이터로 다시 렌더링
  };

  const renderCategoryPanel = (categoryKey) => {
    if(!_dataReady)return;
    setSidebarSpecialtyTitle(CAT1_TO_LP_GROUP[categoryKey] || categoryKey);
    const lpPanel = document.getElementById('lpPanel');
    if (!lpPanel) return;

    const catNames = {
      '공장창고':     '공장·창고',
      '상가사무실':   '상가·사무실',
      '토지':         '토지',
      '주거용':       '주거용',
      '단독전원주택': '단독·전원주택',
      '건물빌딩':     '건물·빌딩',
      // 레거시
      '상가': '상가·사무실', '오피스텔': '오피스텔', '단독주택': '단독·전원주택',
    };
    const catName = catNames[categoryKey] || categoryKey;

    // 카테고리 카드 액티브 스타일 적용
    document.querySelectorAll('.cat-card').forEach(card => {
      const href = card.getAttribute('href') || '';
      if (href.includes(`category=${categoryKey}`)) {
        card.classList.add('active');
      } else {
        card.classList.remove('active');
      }
    });

    const allListings = _listings;
    const categoryListings = allListings.filter(item => getCategory1(item) === categoryKey && !isCompleted(item));

    const renderCard = (item) => {
      const isFactory   = categoryKey === '공장창고';
      const isStore     = categoryKey === '상가사무실';
      const isLand      = categoryKey === '토지';
      const isOfficetel = categoryKey === '주거용';
      const isHouse     = categoryKey === '단독전원주택' || categoryKey === '건물빌딩';

      const imgSrc = getThumbnail(item);

      const formatArea = formatAreaPair;

      let areaHighlightHTML = '';
      if (isFactory) {
        // 공장창고: 건축면적 + 대지
        const bldgM2 = item.buildingAreaM2 ?? item.buildingArea;
        const bldgPy = item.buildingAreaPy;
        const landM2 = item.landAreaM2 ?? item.landArea;
        const areaStr = formatArea(bldgM2, bldgPy);
        const landStr = landM2 ? `${formatAreaNumber(landM2)}㎡` : '';
        areaHighlightHTML = `<span class="lp-area-highlight"><span class="lp-area-lbl">건축</span> <strong class="lp-area-val">${areaStr}</strong></span>` + (landStr ? ` <span class="lp-area-extra">· 대지 ${landStr}</span>` : '');
      } else if (isStore) {
        // 상가사무실: 전용 + 공급
        const exclM2 = item.exclusiveAreaM2 ?? item.exclusiveArea;
        const exclPy = item.exclusiveAreaPy;
        const supM2 = item.supplyAreaM2 ?? item.contractArea;
        const supPy = item.supplyAreaPy;
        const exclStr = formatArea(exclM2, exclPy);
        const supStr = formatArea(supM2, supPy);
        areaHighlightHTML = `<span class="lp-area-highlight"><span class="lp-area-lbl">전용</span> <strong class="lp-area-val">${exclStr}</strong>` + (supStr ? ` · <span class="lp-area-lbl">공급</span> <strong class="lp-area-val">${supStr}</strong>` : '') + `</span>`;
      } else if (isLand) {
        // 토지: 토지면적
        const m2 = item.areaM2 ?? item.landArea ?? item.area;
        const py = item.areaPy;
        const areaStr = formatArea(m2, py);
        const extraVal = item.zoningArea || '';
        areaHighlightHTML = `<span class="lp-area-highlight"><span class="lp-area-lbl">토지</span> <strong class="lp-area-val">${areaStr}</strong></span>` + (extraVal ? ` <span class="lp-area-extra">· ${extraVal}</span>` : '');
      } else if (isOfficetel) {
        // 주거용 (아파트/오피스텔): 전용면적
        const m2 = item.exclusiveAreaM2 ?? item.exclusiveArea;
        const py = item.exclusiveAreaPy;
        const areaStr = formatArea(m2, py);
        const extraVal = item.floorInfo || item.floor || '';
        areaHighlightHTML = `<span class="lp-area-highlight"><span class="lp-area-lbl">전용</span> <strong class="lp-area-val">${areaStr}</strong></span>` + (extraVal ? ` <span class="lp-area-extra">· ${extraVal}</span>` : '');
      } else if (isHouse) {
        // 단독전원주택/건물빌딩: 건물 + 대지
        const bldgM2 = item.buildingAreaM2 ?? item.buildingArea ?? item.area;
        const bldgPy = item.buildingAreaPy ?? item.areaPy;
        const areaStr = formatArea(bldgM2, bldgPy);
        const landM2 = item.landAreaM2 ?? item.landArea;
        const landStr = landM2 ? `${formatAreaNumber(landM2)}㎡` : '';
        areaHighlightHTML = `<span class="lp-area-highlight"><span class="lp-area-lbl">건물</span> <strong class="lp-area-val">${areaStr}</strong></span>` + (landStr ? ` <span class="lp-area-extra">· 대지 ${landStr}</span>` : '');
      }

      // 카테고리별 카드 테마 클래스 매핑
      const themeMap = {
        '공장창고': 'factory-card',
        '상가': 'store-card',
        '토지': 'land-card',
        '오피스텔': 'officetel-card',
        '단독주택': 'house-card'
      };
      const cardThemeClass = themeMap[categoryKey] || 'factory-card';

      // 유형 레이블의 테마 컴제란 뮣 클래스
      const typeLabelTheme = isFactory ? 'type-factory'
        : isStore ? 'type-store'
        : isLand ? 'type-land'
        : isOfficetel ? 'type-officetel'
        : 'type-house';


      const typeLabel = catNames[categoryKey] || categoryKey;
      
      let ribbonHTML = '';
      let ribbonText = '';
      if (item.stickers && Array.isArray(item.stickers) && item.stickers.length > 0) {
        ribbonText = item.stickers[0];
      } else if (item.ribbon) {
        ribbonText = item.ribbon;
      }
      if (ribbonText) {
        ribbonHTML = `<div class="lp-rec-ribbon">${ribbonText}</div>`;
      }

      return `
        <div class="lp-rec-card ${cardThemeClass}" data-id="${item.id || ''}" style="cursor: pointer;">
          <div class="lp-rec-img-wrap">
            <img src="${imgSrc}" alt="${typeLabel}" class="lp-rec-img" />
            ${ribbonHTML}
          </div>
          <div class="lp-rec-body">
            <div class="lp-rec-row lp-rec-row-top">
              <div class="lp-rec-type ${typeLabelTheme}">${typeLabel}</div>
              ${getDealBadgeHTML(item.dealType)}
            </div>
            <div class="lp-rec-row lp-rec-row-price">
              <div class="lp-rec-price">${formatCardPrice(item)}</div>
            </div>
            <div class="lp-rec-row lp-rec-row-mid">
              ${item.title || item.description}
            </div>
            <div class="lp-rec-row lp-rec-row-area">
              ${areaHighlightHTML}
            </div>
            <div class="lp-rec-row lp-rec-row-bot">
              ${getDisplayAddress(item)}
            </div>
          </div>
        </div>
      `;
    };

    // 2컬럼 레이아웃으로 분산 정렬
    const leftListings = categoryListings.filter((_, idx) => idx % 2 === 0);
    const rightListings = categoryListings.filter((_, idx) => idx % 2 === 1);

    const leftHTML = leftListings.map(renderCard).join('');
    const rightHTML = rightListings.map(renderCard).join('');

    // lpPanel에 카테고리뷰 모드 클래스 추가 (패딩-라이트 제어)
    lpPanel.classList.add('cat-view-mode');

    lpPanel.innerHTML = `
      <div class="lp-cat-view" id="lpCatView">
        <div class="lp-cat-view-header">
          <h3 class="lp-cat-view-title">
            <span>📂 ${catName} 전체매물</span>
            ${mapToggleHTML()}
            <button class="lp-cat-back-btn" id="lpCatBackBtn">추천매물 보기로 돌아가기 ↩</button>
          </h3>
        </div>
        <div class="lp-cat-2col-scroll">
          ${categoryListings.length ? '' : '<div class="lp-panel-empty" style="padding:20px 16px;">현재 등록된 매물이 없습니다. 찾으시는 조건을 031-949-8969로 알려 주세요.</div>'}
          <div class="lp-cat-2col-grid">
            <div class="lp-cat-col-left">
              ${leftHTML}
            </div>
            <div class="lp-cat-col-right">
              ${rightHTML}
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('lpCatBackBtn')?.addEventListener('click', () => {
      restoreDefaultPanel();
    });

    lpPanel.querySelectorAll('.lp-rec-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        if (id) {
          const found = allListings.find(x => x.id === id);
          if (found) openModalFull(found);
        }
      });
    });

    // 스크롤 상단으로 초기화
    document.querySelector('.lp-cat-2col-scroll')?.scrollTo(0, 0);

    // 해당 카테고리 실제 매물 기준으로 지도 마커 업데이트
    const forMap = _listings.filter(item => getCategory1(item) === categoryKey);
    _mapItems = forMap;
    if (map) placeMarkers(forMap);
  };

  // ── 카카오맵 ──
  let map = null, openIw = null, markerClusterer = null, markerRenderSeq = 0;
  let _mapReady = false;   // 지도 초기화 완료 플래그
  let _dataReady = false;  // Supabase 로드 완료 플래그
  let _dataLoadFailed = false;
  const listingLoadingMessage=()=>_dataLoadFailed?'현재 매물 목록을 불러올 수 없습니다. 아래 공개 매물 바로가기 또는 전화상담을 이용해 주세요.':'매물 목록을 불러오는 중입니다…';
  const activeMarkers = [];

  // 매물종류별 숫자 원형 마커 색상
  const MARKER_COLORS = {
    '공장·창고':     '#0d9488',
    '상가·사무실':   '#e53e3e',
    '토지':         '#f97316',
    '주거용':       '#2563eb',
    '단독·전원주택': '#16a34a',
    '건물·빌딩':     '#7c3aed',
  };
  const MARKER_COLOR_MIXED = '#64748b';
  const getMarkerColorByCategory = (category1) => {
    const label = CAT1_DISPLAY[normalizeCategoryParam(category1)] || getPropertyTypeLabel(category1);
    return MARKER_COLORS[label] || MARKER_COLOR_MIXED;
  };

  // ── 좌표 필드명 추출 헬퍼 (lat/lng, latitude/longitude 등 모두 지원) ──
  const _getLat = i => {
    const v = i.lat ?? i.latitude ?? i.coordY ?? i.y ?? null;
    return (v !== null && !isNaN(Number(v))) ? Number(v) : null;
  };
  const _getLng = i => {
    const v = i.lng ?? i.longitude ?? i.coordX ?? i.x ?? null;
    return (v !== null && !isNaN(Number(v))) ? Number(v) : null;
  };
  const _hasCoord = i => _getLat(i) !== null && _getLng(i) !== null;
  const getListingAddress = (item = {}) => {
    return getMapSearchAddress(item);
  };
  const getListingAddressCandidates = (item = {}) => {
    const values = ['mapAddress', 'map_address', 'roadAddress', 'road_address', 'jibunAddress', 'jibun_address', 'address', 'publicAddress', 'public_address']
      .map(field => (typeof item[field] === 'string' ? item[field].trim() : ''))
      .filter(Boolean);
    const list = [];
    const add = value => {
      const clean = String(value || '').replace(/\s+/g, ' ').trim();
      if (clean && !list.includes(clean)) list.push(clean);
    };
    const address = getMapSearchAddress(item);
    const display = getPublicAddress(item);

    values.forEach(add);
    if (display && address && address !== display) {
      add(`${display} ${address}`);
      if (!/^경기|^서울|^인천|^부산|^대구|^광주|^대전|^울산|^세종|^강원|^충청|^전라|^경상|^제주/.test(display)) {
        add(`경기도 ${display} ${address}`);
      }
    }
    values.forEach(value => {
      if (/^파주/.test(value)) add(`경기도 ${value}`);
    });
    return list;
  };

  // ── 필드 헬퍼 ──
  const isCompleted = i => i.is_completed === true || i.status === 'done' || i.status === '거래완료';
  const isRec       = i => hasPromotionSticker(i, '추천매물');
  const isNew       = i => i.is_new === true;
  const dealClass   = t => t === '매매' ? 'deal-mae' : t === '전세' ? 'deal-jeon' : t === '월세' ? 'deal-wol' : 'deal-im';

  // ── 카운트 업데이트 ──
  const updateCounts = () => {
    const all = _listings;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = `(${v})`; };
    set('cnt-all', all.length);
    ['공장창고','상가사무실','토지','주거용','단독전원주택','건물빌딩'].forEach(cat => {
      set(`cnt-${cat}`, all.filter(i => getCategory1(i) === cat).length);
    });
  };

  // ── 지도 마커 (숫자 원형 마커) ──
  const updateDynamicCounts = () => {
    const all = _listings.filter(i => !isCompleted(i));
    const ensureBadge = (el) => {
      if (!el) return null;
      let badge = el.querySelector('.lp-cat-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'lp-cat-badge';
        el.appendChild(badge);
      }
      return badge;
    };
    const setBadge = (el, count) => {
      const badge = ensureBadge(el);
      if (badge) badge.textContent = count.toLocaleString('ko-KR');
      el.classList.toggle('is-empty', count === 0); // 매물 0건 분류는 흐리게/숨김
    };
    document.querySelectorAll('.lp-cat-all').forEach(el => setBadge(el, all.length));
    LP_CATEGORY_TREE.forEach(group => {
      const groupCount = all.filter(group.match).length;
      document.querySelectorAll(`.lp-cat-group-toggle[data-group="${group.key}"]`).forEach(el => setBadge(el, groupCount));
      group.children.forEach(child => {
        const childCount = all.filter(child.match).length;
        document.querySelectorAll(`.lp-cat-sub-item[data-group="${group.key}"][data-child="${child.key}"]`).forEach(el => setBadge(el, childCount));
      });
    });
  };

  // 공개 주소에서 동(리)까지만 뽑는다: "파주시 탄현면 축현리 12-3" → 축현리
  const getListingDong = (item) => {
    const tokens = (getPublicAddress(item) || '').split(/\s+/).filter(Boolean);
    let last = -1;
    tokens.forEach((t, i) => { if (/^[가-힣]+\d*(동|리|가|읍|면)$/.test(t)) last = i; });
    if (last < 0) last = tokens.length - 1;   // 동 이름이 없으면 주소 마지막 말로 묶는다
    if (last < 0) return null;
    const city = tokens.find(t => /(시|군)$/.test(t)) || '';
    return { key: `${city} ${tokens[last]}`, label: tokens[last], address: tokens.slice(0, last + 1).join(' ') };
  };
  // 가까운 동 표시가 서로 겹치면 아래로 살짝 밀어 모두 읽히게 한다 (지도를 옮기거나 확대할 때마다 다시 계산)
  const spreadDongMarkers = () => {
    const els = [...document.querySelectorAll('#map .lp-dong-marker')];
    els.forEach(el => { el.style.transform = ''; });
    const placedRects = [];
    els.map(el => ({ el, r: el.getBoundingClientRect() }))
      .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)
      .forEach(({ el, r }) => {
        let shift = 0;
        for (let i = 0; i < placedRects.length; i++) {
          const p = placedRects[i];
          if (r.left < p.right + 3 && r.right > p.left - 3 && r.top + shift < p.bottom + 3 && r.bottom + shift > p.top - 3) {
            shift = p.bottom + 3 - r.top;
            i = -1; // 밀어낸 자리에서 다시 확인
          }
        }
        if (shift) el.style.transform = `translateY(${Math.round(shift)}px)`;
        placedRects.push({ left: r.left, right: r.right, top: r.top + shift, bottom: r.bottom + shift });
      });
  };
  // 지도에서 고른 동 — 오른쪽 목록만 그 동 매물로 좁힌다
  let _panelDong = null;
  const setPanelDong = (dong) => {
    _panelDong = dong;
    document.querySelectorAll('.lp-dong-marker').forEach(el => el.classList.toggle('is-active', el.dataset.dong === dong?.key));
    document.getElementById('lpPanel')?.classList.remove('cat-view-mode');
    renderSpecialPanels();
  };

  const placeMarkers = (items) => {
    if (!isMapOpen()) return;   // 지도가 접혀 있으면 펼칠 때 표시
    console.log('[placeMarkers] 호출됨 | map준비:', _mapReady, '| 매물수:', items.length);
    if (!map || typeof kakao === 'undefined') {
      console.warn('[placeMarkers] 지도 미초기화 — 건너뜀');
      return;
    }
    const renderSeq = ++markerRenderSeq;
    markerClusterer?.clear();
    activeMarkers.forEach(m => m.setMap(null));
    activeMarkers.length = 0;
    if (openIw) { openIw.close(); openIw = null; }

    // 매물의 정확한 위치는 공개하지 않으므로, 동(리) 단위로 묶어 동 중심에 "와동동 6"처럼 표시한다.
    const groups = new Map();
    items.filter(i => !isCompleted(i)).forEach(item => {
      const area = getListingDong(item);
      if (!area) return;
      if (!groups.has(area.key)) groups.set(area.key, { ...area, items: [] });
      groups.get(area.key).items.push(item);
    });
    if (!groups.size) return;

    const bounds = new kakao.maps.LatLngBounds();
    let placed = 0, fitTimer = null, fitCoords = null;
    const hasPaju = [...groups.values()].some(g => g.key.startsWith('파주시'));
    const addGroup = (group, coords) => {
      if (renderSeq !== markerRenderSeq) return;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'lp-dong-marker';
      el.dataset.dong = group.key;
      el.classList.toggle('is-active', _panelDong?.key === group.key);
      el.setAttribute('aria-label', `${group.label} 매물 ${group.items.length}건 보기`);
      el.innerHTML = `<span>${escapeHTML(group.label)}</span><b>${group.items.length}</b>`;
      el.addEventListener('click', () => {
        if (group.items.length === 1) { openModalFull(group.items[0]); return; }
        setPanelDong(_panelDong?.key === group.key ? null : { key: group.key, label: group.label });
      });
      activeMarkers.push(new kakao.maps.CustomOverlay({ map, position: coords, content: el, yAnchor: 0.5, zIndex: 3, clickable: true }));
      // 첫 화면은 파주·운정이 가깝게 보이도록 파주 매물에만 맞춘다 (파주 매물이 없으면 전체에 맞춤)
      if (!hasPaju || group.key.startsWith('파주시')) { bounds.extend(coords); placed++; fitCoords = coords; }
      clearTimeout(fitTimer);
      fitTimer = setTimeout(() => {
        if (renderSeq !== markerRenderSeq) return;
        if (placed === 1) { map.setCenter(fitCoords); map.setLevel(6); }
        else if (placed > 1) map.setBounds(bounds, 40, 50, 40, 50);
        spreadDongMarkers();
      }, 250);
    };

    const geocoder = kakao.maps.services ? new kakao.maps.services.Geocoder() : null;
    groups.forEach(group => {
      const useItemCoord = () => {
        const item = group.items.find(_hasCoord);
        if (item) addGroup(group, new kakao.maps.LatLng(_getLat(item), _getLng(item)));
      };
      if (!geocoder) { useItemCoord(); return; }
      const queries = [`경기도 ${group.address}`, group.address];
      const tryNext = (idx) => {
        if (idx >= queries.length) { useItemCoord(); return; }
        geocoder.addressSearch(queries[idx], (result, status) => {
          if (status === kakao.maps.services.Status.OK && result?.[0]) addGroup(group, new kakao.maps.LatLng(Number(result[0].y), Number(result[0].x)));
          else tryNext(idx + 1);
        });
      };
      tryNext(0);
    });
  };

  // ── 지도+데이터 모두 준비됐을 때 마커 표시 ──
  // applyFilters()가 이미 계산해 둔 filtered(사이드바 sidebarMatch 포함 전체 필터 결과)를 그대로 사용한다.
  // 과거에는 여기서 category1만으로 별도 필터링해 sidebarMatch(예: 건물·빌딩에서 상가주택/다가구주택 제외)를
  // 무시한 채 마커를 덮어써, 카드 목록과 지도 마커 개수가 어긋나는 문제가 있었다.
  const _tryShowMarkers = () => {
    if (!_mapReady || !_dataReady) return;
    console.log('[_tryShowMarkers] 마커 표시 시작 | 필터 적용된 매물수:', filtered.length);
    placeMarkers(filtered);
  };

  // ── 지도 초기화 ──
  const loadKakaoMaps = (onReady, onFail) => {
    if (window.kakao && kakao.maps) {
      kakao.maps.load(onReady);
      return;
    }

    let script = document.getElementById('kakaoMapSdkLoader');
    const handleLoad = () => {
      if (window.kakao && kakao.maps) kakao.maps.load(onReady);
      else if (onFail) onFail();
    };
    const handleError = () => { if (onFail) onFail(); };

    if (script) {
      script.addEventListener('load', handleLoad, { once: true });
      script.addEventListener('error', handleError, { once: true });
      return;
    }

    script = document.createElement('script');
    script.id = 'kakaoMapSdkLoader';
    script.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=0cf11ac4a1f56654aa6b7f66b7b0d05f&libraries=services,clusterer&autoload=false';
    script.onload = handleLoad;
    script.onerror = handleError;
    document.head.appendChild(script);
  };

  // ── 지도 접기/펼치기 — PC는 펼친 채로 시작, 휴대폰·태블릿은 "지도로 보기"를 누르면 연다 ──
  const isMapOpen = () => !!document.getElementById('lpBody')?.classList.contains('map-open');
  const mapToggleHTML = () => `<button type="button" class="lp-map-toggle" aria-controls="lpCenter" aria-expanded="${isMapOpen()}">${isMapOpen() ? '지도 닫기' : '지도로 보기'}</button>`;
  // PC는 지도를 펼친 채로 시작한다. 손님이 지도를 닫았으면 같은 방문 동안에는 닫은 상태를 유지
  const MAP_CLOSED_KEY = 'hitop-map-closed';
  const mapWasClosed = () => { try { return sessionStorage.getItem(MAP_CLOSED_KEY) === '1'; } catch { return false; } };
  if (window.matchMedia('(min-width: 1100px)').matches && !mapWasClosed()) document.getElementById('lpBody')?.classList.add('map-open');
  let _mapItems = null;   // 카테고리 보기에서 지도에 따로 표시할 매물 (없으면 현재 필터 결과)
  document.getElementById('lpPanel')?.addEventListener('click', (e) => {
    if (!e.target.closest('.lp-map-toggle')) return;
    const open = document.getElementById('lpBody').classList.toggle('map-open');
    try { sessionStorage.setItem(MAP_CLOSED_KEY, open ? '0' : '1'); } catch { /* 저장이 막힌 브라우저 */ }
    const btn = document.querySelector('#lpPanel .lp-map-toggle');
    if (btn) { btn.textContent = open ? '지도 닫기' : '지도로 보기'; btn.setAttribute('aria-expanded', String(open)); }
    if (!open && _panelDong) setPanelDong(null);
    if (!open || !map) return;
    // 접혀 있는 동안에는 크기가 0이라, 펼친 뒤 크기를 다시 재고 마커를 표시한다
    map.relayout();
    if (_dataReady) placeMarkers(_mapItems || filtered);
    if (window.matchMedia('(max-width: 768px)').matches) document.getElementById('lpCenter')?.scrollIntoView({ block: 'start' });
  });

  const relayoutMainMap = () => {
    if (!isMapOpen()) return;
    if (!map || typeof kakao === 'undefined') return;
    const center = map.getCenter();
    map.relayout();
    map.setCenter(center);
  };

  const scheduleMainMapRelayout = () => {
    [0, 120, 360].forEach(delay => {
      window.setTimeout(relayoutMainMap, delay);
    });
  };

  window.addEventListener('load', () => {
    const mapEl = document.getElementById('map');
    if (!mapEl) return;
    const showMapLoadError = () => {
      console.warn('[Map] Kakao Maps SDK 로드 실패');
      mapEl.innerHTML = '<div class="map-loading">지도를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</div>';
    };
    loadKakaoMaps(() => {
      mapEl.innerHTML = '';
      map = new kakao.maps.Map(mapEl, {
        center: new kakao.maps.LatLng(37.7512, 126.7820),
        level: 7
      });
      if (kakao.maps.MarkerClusterer) {
        markerClusterer = new kakao.maps.MarkerClusterer({
          map,
          averageCenter: true,
          minLevel: 6,
          minClusterSize: 2,
        });
      }
      if (typeof map.setDraggable === 'function') map.setDraggable(true);
      if (typeof map.setZoomable === 'function') map.setZoomable(true);
      kakao.maps.event?.addListener(map, 'idle', spreadDongMarkers);
      scheduleMainMapRelayout();
      _mapReady = true;
      console.log('[Map] 카카오맵 초기화 완료');
      applyFilters();
      _tryShowMarkers();
    }, showMapLoadError);
  });

  window.addEventListener('resize', scheduleMainMapRelayout);
  window.addEventListener('orientationchange', scheduleMainMapRelayout);

  // ── 모달 열기 (미니맵 + 거래상태 배지 표시) ──
  const openModalFull = (item) => {
    openModal(item);
    const doneTag = document.getElementById('modalDoneTag');
    if (doneTag) {
      const completed = isCompleted(item);
      const statusText = item.status || (completed ? '거래완료' : '거래가능');
      if (statusText) {
        doneTag.textContent = statusText;
        doneTag.classList.remove('hidden');
        
        // 상태별 테마 색상 (CSS 클래스를 유지하되 인라인 스타일로 안전하고 유려하게 대입)
        if (statusText === '거래완료') {
          doneTag.style.background = '#fee2e2';
          doneTag.style.color = '#dc2626';
        } else if (statusText === '상담중') {
          doneTag.style.background = '#ffedd5';
          doneTag.style.color = '#ea580c';
        } else if (statusText === '계약진행') {
          doneTag.style.background = '#f3e8ff';
          doneTag.style.color = '#7c3aed';
        } else { // 거래가능
          doneTag.style.background = '#e0f2fe';
          doneTag.style.color = '#0284c7';
        }
      } else {
        doneTag.classList.add('hidden');
      }
    }
    const minimapWrap = document.getElementById('modalBodyMapWrap') || document.getElementById('modalMinimapWrap');
    const minimapEl   = document.getElementById('modalBodyMap') || document.getElementById('modalMiniMap');
    if (!minimapWrap || !minimapEl) return;
    const modalAddressList = getListingAddressCandidates(item);
    minimapWrap.style.display = _hasCoord(item) || modalAddressList.length ? 'block' : 'none';
    const showModalMapLoadError = () => {
      minimapWrap.style.display = 'block';
      minimapEl.innerHTML = '<div class="map-loading">지도를 불러올 수 없습니다</div>';
    };

    loadKakaoMaps(() => {
      const renderMinimap = (coords) => {
        minimapWrap.style.display = 'block';
        minimapEl.innerHTML = '';
        const mm = new kakao.maps.Map(minimapEl, { center: coords, level: 4 });
        new kakao.maps.Marker({ map: mm, position: coords });
        window.setTimeout(() => {
          mm.relayout();
          mm.setCenter(coords);
        }, 120);
      };

      if (_hasCoord(item)) {
        const coords = new kakao.maps.LatLng(_getLat(item), _getLng(item));
        renderMinimap(coords);
      } else if (modalAddressList.length && kakao.maps.services) {
        const geocoder = new kakao.maps.services.Geocoder();
        const tryNextAddress = (idx) => {
          if (idx >= modalAddressList.length) {
            showModalMapLoadError();
            return;
          }
          geocoder.addressSearch(modalAddressList[idx], (result, status) => {
            if (status !== kakao.maps.services.Status.OK || !result || !result[0]) {
              tryNextAddress(idx + 1);
              return;
            }
            const coords = new kakao.maps.LatLng(Number(result[0].y), Number(result[0].x));
            renderMinimap(coords);
          });
        };
        tryNextAddress(0);
      } else if (modalAddressList.length) {
        showModalMapLoadError();
      }
    }, showModalMapLoadError);
  };

  // ── 페이지네이션 HTML ──
  const paginationHTML = (current, total) => {
    if (total <= 1) return '';
    let html = '';
    if (current > 1) html += `<button class="lp-page-btn" data-pg="${current - 1}">‹</button>`;
    const s = Math.max(1, current - 2);
    const e = Math.min(total, s + 4);
    for (let p = s; p <= e; p++) {
      html += `<button class="lp-page-btn${p === current ? ' active' : ''}" data-pg="${p}">${p}</button>`;
    }
    if (current < total) html += `<button class="lp-page-btn" data-pg="${current + 1}">›</button>`;
    return html;
  };

  // ── 오른쪽 패널: 최근 등록 매물 (최신순, 내부 스크롤) ──
  // 정렬 기준 (추천순 / 최신순 / 가격 낮은순 / 가격 높은순 / 면적 넓은순)
  let _panelSort = 'recommend';
  const _priceKey = (i) => {
    const big = (v) => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); if (!n || isNaN(n)) return 0; return n >= 100000000 ? n / 10000 : n; };
    const deal = i.dealType || '';
    if (deal === '월세' || deal === '임대') return wonToManwon(i.deposit) || 0;
    if (deal === '전세') return big(i.deposit ?? i.price);
    return big(i.salePrice ?? i.price ?? i.presalePrice);
  };
  const _areaKey = (i) => (getComparableAreaPy(i) || 0) * M2_PER_PY;

  const renderSpecialPanels = () => {
    if(!_dataReady)return;
    const lpPanel = document.getElementById('lpPanel');
    if (!lpPanel) return;

    // 거래완료 제외, 현재 필터 기준 적용 → pinSlot 우선, 이후 createdAt 내림차순 정렬
    const recentItems = filtered.filter(i => !isCompleted(i) && (!_panelDong || getListingDong(i)?.key === _panelDong.key)).sort((a, b) => {
      const pa = a.pinSlot || 0, pb = b.pinSlot || 0;
      if (pa !== pb) {
        if (pa > 0 && pb > 0) return pa - pb; // 1번이 2번보다 위
        return pb > 0 ? 1 : -1;
      }
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    const _created = (i) => (i.createdAt ? new Date(i.createdAt).getTime() : 0);
    if (_panelSort === 'new') recentItems.sort((a, b) => _created(b) - _created(a));
    else if (_panelSort === 'priceAsc') recentItems.sort((a, b) => (_priceKey(a) || Infinity) - (_priceKey(b) || Infinity));
    else if (_panelSort === 'priceDesc') recentItems.sort((a, b) => _priceKey(b) - _priceKey(a));
    else if (_panelSort === 'areaDesc') recentItems.sort((a, b) => _areaKey(b) - _areaKey(a));
    const isSearching = !!(flt.kw || flt.formDeal || flt.minPrice || flt.maxPrice || flt.minAreaPy || flt.maxAreaPy);
    const hasPinned = recentItems.some(i => (i.pinSlot || 0) > 0);

    const miniCardHTML = item => {
      const thumb    = getThumbnail(item);
      const fallback = getDefaultImageByCategory(getCategory1(item));
      const label    = getPropertyTypeLabel(item);
      const safeTitle = (item.title || '(제목 없음)').replace(/"/g, '&quot;');
      const areaHTML = getCardAreaHTML(item);
      const isSample = thumb.startsWith('images/') || thumb === fallback || thumb.startsWith('data:image/svg+xml');
      const imgClass = `lp-mini-img${isSample ? ' lp-mini-img--sample' : ''}`;
      const verifiedHTML = getListingVerifiedBadgeHTML(item, 'lp-mini-verified');

      // ── 이미지 위 좌측 상태 배지 (최대 2개) ──
      const statusBadges = [];
      const _pinSlot = item.pinSlot || 0;
      if (_pinSlot === 1 || _pinSlot === 2) {
        statusBadges.push(`<span class="mcb mcb-pin">📌 대표추천</span>`);
      } else if (hasPromotionSticker(item, '추천매물')) {
        statusBadges.push(`<span class="mcb mcb-rec">⭐ 추천매물</span>`);
      }
      if (hasPromotionSticker(item, '급매물'))   statusBadges.push(`<span class="mcb mcb-urgent">급매물</span>`);
      if (item.isExclusive === true || item.is_exclusive === true)
                                   statusBadges.push(`<span class="mcb mcb-excl">전속</span>`);
      // 7일 이내 등록이면 신규 배지
      const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : 0;
      if (!statusBadges.length && createdMs && Date.now() - createdMs < 7 * 86400000)
                                   statusBadges.push(`<span class="mcb mcb-new">NEW</span>`);

      const badgeRow = statusBadges.length
        ? `<div class="mc-status-badges">${statusBadges.join('')}</div>` : '';

      // 매물번호 (고객용 단축번호)
      const propNo = getShortListingNo(item);
      const propNoHTML = propNo ? `<div class="mc-propno">No. ${propNo}</div>` : '';

      return `<article class="lp-mini-card" data-id="${item.id}">
        <div class="lp-mini-img-wrap">
          <img src="${thumb}" alt="${safeTitle}" class="${imgClass}"
               onerror="this.onerror=null;this.src='${fallback}';" />
          ${badgeRow}
        </div>
        <div class="lp-mini-body">
          <div class="mc-top-row">
            <span class="lp-mini-type-tag">${label}</span>
            ${propNoHTML}
          </div>
          <div class="lp-mini-title">${item.title || '(제목 없음)'}</div>
          ${verifiedHTML}
          <div class="lp-mini-price-row">
            ${getDealBadgeHTML(item.dealType)}
            <span class="lp-mini-price">${getCardPriceHTML(item)}</span>
          </div>
          <div class="lp-mini-addr">📍 ${getDisplayAddress(item) || '-'}</div>
          ${areaHTML ? `<div class="lp-mini-area">${areaHTML}</div>` : ''}
        </div>
      </article>`;
    };

    lpPanel.innerHTML = `
      <div class="lp-panel-hd-sticky">
        <span class="lp-panel-hd-title">${_panelDong ? `${escapeHTML(_panelDong.label)} 매물 <button type="button" class="lp-dong-clear">전체 보기</button>` : isSearching ? '검색 결과' : hasPinned ? '⭐ 추천 매물' : '🆕 최근 등록 매물'}</span>
        <span class="lp-panel-hd-right">
          ${mapToggleHTML()}
          <select class="lp-sort-select" aria-label="정렬">
            ${[['recommend','추천순'],['new','최신순'],['priceAsc','가격 낮은순'],['priceDesc','가격 높은순'],['areaDesc','면적 넓은순']].map(([v, t]) => `<option value="${v}"${v === _panelSort ? ' selected' : ''}>${t}</option>`).join('')}
          </select>
          <span class="lp-panel-hd-count">${recentItems.length}건</span>
        </span>
      </div>
      <div class="lp-panel-scroll-body">
        ${recentItems.length
          ? `<div class="lp-panel-section-body">${recentItems.map(miniCardHTML).join('')}</div>`
          : `<div class="lp-panel-empty" style="padding:20px 16px;">${isSearching ? '조건에 맞는 매물이 없습니다. 조건을 넓혀 보시거나 031-949-8969로 문의해 주세요.' : '등록된 매물이 없습니다.'}</div>`}
      </div>`;

    lpPanel.querySelector('.lp-dong-clear')?.addEventListener('click', () => setPanelDong(null));
    lpPanel.querySelector('.lp-sort-select')?.addEventListener('change', (e) => {
      _panelSort = e.target.value;
      renderSpecialPanels();
    });

    lpPanel.querySelectorAll('.lp-mini-card').forEach(card => {
      const found = _listings.find(x => x.id === card.dataset.id);
      if (found) ensureListingActionButton(card.querySelector('.lp-mini-img-wrap'), found, 'listing-favorite-btn lp-mini-favorite-btn');
      card.addEventListener('click', () => {
        if (found) openModalFull(found);
      });
    });
  };

  // ── 전체 매물 그리드 카드 HTML ──
  const fullCardHTML = item => {
    const done    = isCompleted(item);
    const cat1    = getCategory1(item);
    const catLabel = getPropertyTypeLabel(item);
    const imgSrc  = getThumbnail(item);
    const areaHTML = getCardAreaHTML(item);
    const verifiedHTML = getListingVerifiedBadgeHTML(item, 'lp-all-verified');
    return `
      <article class="lp-all-card${done ? ' lp-all-done' : ''}" data-id="${item.id}">
        <div class="lp-all-img">
          ${imgSrc ? `<img src="${imgSrc}" alt="${item.title}" loading="lazy" onerror="this.style.display='none'" />` : ''}
          ${done ? '<div class="lp-all-sold">거래완료</div>' : ''}
          <span class="lp-all-cat-tag">${catLabel}</span>
          ${(item.pinSlot === 1 || item.pinSlot === 2)
            ? '<span class="promo-pin-sticker">📌 대표추천</span>'
            : isRec(item)
            ? '<span class="promo-rec-sticker">⭐ 추천매물</span>'
            : ''}
          ${hasPromotionSticker(item, '급매물') ? '<span style="position:absolute;bottom:6px;right:6px;background:#e53e3e;color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:4px;line-height:1.4;">급매물</span>' : ''}
        </div>
        <div class="lp-all-body">
          <div class="lp-all-row-top">
            <span class="lp-all-type-tag">${catLabel}</span>
            ${getDealBadgeHTML(item.dealType)}
          </div>
          <div class="lp-all-price">${getCardPriceHTML(item)}</div>
          <div class="lp-all-title">${item.title || ''}</div>
          ${verifiedHTML}
          ${areaHTML ? `<div class="lp-all-area-wrap">${areaHTML}</div>` : ''}
          ${getParkingMetaHTML(item, 'lp-all-parking')}
          <div class="lp-all-addr">${getDisplayAddress(item)}</div>
          <a class="lp-all-detail-link" href="listing-detail.html?id=${encodeURIComponent(item.id)}">상세페이지 보기</a>
        </div>
      </article>`;
  };

  // ── 전체 그리드 렌더 ──
  const renderAllGrid = () => {
    if(!_dataReady)return;
    const cardsEl = document.getElementById('listingCards');
    const countEl = document.getElementById('listCount');
    if (!cardsEl) return;
    const total      = filtered.length;
    if (countEl) countEl.textContent = total;
    const totalPages = Math.ceil(total / ALL_SIZE);
    const items      = filtered.slice((allPage - 1) * ALL_SIZE, allPage * ALL_SIZE);
    cardsEl.innerHTML = items.length
      ? items.map(fullCardHTML).join('')
      : '<div class="lp-empty" style="grid-column:1/-1;">조건에 맞는 매물이 없습니다.</div>';
    cardsEl.querySelectorAll('.lp-all-card').forEach(card => {
      const foundForLink = filtered.find(x => x.id === card.dataset.id);
      const detailLink = card.querySelector('.lp-all-detail-link');
      if (foundForLink && detailLink) detailLink.href = getListingDetailUrl(foundForLink);
      if (foundForLink) ensureListingActionButton(card.querySelector('.lp-all-img'), foundForLink, 'listing-favorite-btn lp-all-favorite-btn');
      card.addEventListener('click', (e) => {
        if (e.target.closest('.lp-all-detail-link')) return;
        const found = filtered.find(x => x.id === card.dataset.id);
        if (found) openModalFull(found);
      });
      card.querySelector('.lp-all-detail-link')?.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    });
    const pgEl = document.getElementById('lpPagination');
    if (pgEl) {
      pgEl.innerHTML = paginationHTML(allPage, totalPages);
      pgEl.querySelectorAll('.lp-page-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          allPage = Number(btn.dataset.pg);
          renderAllGrid();
          document.getElementById('allListingsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
  };

  // ── 필터 실행 ──
  const applyFilters = () => {
    if(!_dataReady)return; // Loading or failed requests are not zero inventory.
    const effectiveCat  = flt.cat  || flt.formCat;
    const effectiveDeal = flt.deal || flt.formDeal;
    let items = [..._listings];
    if (effectiveCat)     items = items.filter(i => getCategory1(i) === effectiveCat);
    if (flt.sidebarMatch) items = items.filter(flt.sidebarMatch);
    if (effectiveDeal)    items = items.filter(i => i.dealType === effectiveDeal);
    const minPrice = Number(flt.minPrice);
    const maxPrice = Number(flt.maxPrice);
    const minAreaPy = Number(flt.minAreaPy);
    const maxAreaPy = Number(flt.maxAreaPy);
    if (Number.isFinite(minPrice) && minPrice > 0) items = items.filter(i => (getComparablePriceManwon(i) ?? -1) >= minPrice);
    if (Number.isFinite(maxPrice) && maxPrice > 0) items = items.filter(i => {
      const price = getComparablePriceManwon(i);
      return price !== null && price <= maxPrice;
    });
    if (Number.isFinite(minAreaPy) && minAreaPy > 0) items = items.filter(i => (getComparableAreaPy(i) ?? -1) >= minAreaPy);
    if (Number.isFinite(maxAreaPy) && maxAreaPy > 0) items = items.filter(i => {
      const area = getComparableAreaPy(i);
      return area !== null && area <= maxAreaPy;
    });
    if (flt.kw)        items = items.filter(i => listingMatchesKeyword(i, flt.kw));
    const pinSort = (a, b) => {
      const pa = a.pinSlot || 0, pb = b.pinSlot || 0;
      if (pa !== pb) {
        if (pa > 0 && pb > 0) return pa - pb;
        return pb > 0 ? 1 : -1;
      }
      return 0;
    };
    if (sortMode === 'price') items.sort((a, b) => pinSort(a, b) || Number(getMainPrice(b)) - Number(getMainPrice(a)));
    else items.sort((a, b) => pinSort(a, b) || (b.createdAt || b.id || '').localeCompare(a.createdAt || a.id || ''));
    filtered = items;
    _panelDong = null;
    allPage  = 1;
    renderAllGrid();
    renderSpecialPanels();
    updateCounts();
    updateDynamicCounts();
    _mapItems = null;
    placeMarkers(items);
  };

  // ── 정렬 ──
  const setSortMode = mode => {
    sortMode = mode;
    const isDate = mode === 'date';
    ['sortDateBtn','sortDateBtn2'].forEach(id =>
      document.getElementById(id)?.classList.toggle('active', isDate));
    ['sortPriceBtn','sortPriceBtn2'].forEach(id =>
      document.getElementById(id)?.classList.toggle('active', !isDate));
    applyFilters();
  };
  document.getElementById('sortDateBtn')?.addEventListener('click',  () => setSortMode('date'));
  document.getElementById('sortPriceBtn')?.addEventListener('click', () => setSortMode('price'));
  document.getElementById('sortDateBtn2')?.addEventListener('click',  () => setSortMode('date'));
  document.getElementById('sortPriceBtn2')?.addEventListener('click', () => setSortMode('price'));

  // ── 사이드바 카테고리 클릭 ──
  document.querySelectorAll('.lp-cat-item').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      flt.cat = el.dataset.cat;
      flt.deal = '';
      const fc = document.getElementById('formCatSelect');
      if (fc) fc.value = flt.cat;
      document.querySelectorAll('.lp-cat-item').forEach(x => x.classList.remove('active'));
      el.classList.add('active');
      applyFilters();
    });
  });

  // ── 사이드바 "매물 구분" 아코디언 (LP_CATEGORY_TREE 기반) ──
  const setSidebarActive = (el) => {
    document.querySelectorAll('.lp-catlist-item.active, .lp-cat-sub-item.active')
      .forEach(x => x.classList.remove('active'));
    el?.classList.add('active');
  };
  const openSidebarGroup = (groupKey) => {
    document.querySelectorAll('.lp-cat-group').forEach(g =>
      g.classList.toggle('open', !!groupKey && g.dataset.group === groupKey));
  };
  // 사이드바 선택은 formCatSelect(매물관리 6종 원본 구분)와 값 체계가 달라(예: 주거용은
  // 3개 category1을 묶은 값) 실제 필터에는 관여하지 않고, 큰 카테고리 클릭 시 표시만 맞춰준다.
  const syncFormCatSelect = (groupKey) => {
    const fc = document.getElementById('formCatSelect');
    if (fc) fc.value = groupKey || '';
  };
  const selectCategoryGroup = (groupKey) => {
    const group = LP_CATEGORY_TREE.find(g => g.key === groupKey);
    flt.sidebarMatch = group ? group.match : null;
    flt.cat = '';
    flt.formCat = '';
    syncFormCatSelect(groupKey);
    setSidebarSpecialtyTitle(groupKey);
    openSidebarGroup(groupKey);
    document.querySelectorAll('.lp-catlist-item.active, .lp-cat-sub-item.active')
      .forEach(x => x.classList.remove('active'));
    document.querySelector(`.lp-cat-group-toggle[data-group="${groupKey}"]`)?.classList.add('active');
    document.querySelectorAll('.cat-card').forEach(card => {
      const href = (card.getAttribute('href') || '').split('?')[0];
      const activeHref = {
        '공장창고': 'factory-warehouse.html',
        '상가사무실': 'commercial-office.html',
        '토지': 'land.html',
        '주거용': 'residential.html',
        '건물빌딩': 'building.html',
      }[groupKey];
      card.classList.toggle('active', href === activeHref);
    });
    applyFilters();
  };
  const clearCategoryGroup = () => {
    Object.assign(flt, { cat: '', formCat: '', sidebarMatch: null });
    syncFormCatSelect('');
    setSidebarSpecialtyTitle('');
    openSidebarGroup('');
    document.querySelectorAll('.lp-catlist-item.active, .lp-cat-sub-item.active')
      .forEach(x => x.classList.remove('active'));
    document.querySelector('.lp-cat-all')?.classList.add('active');
    document.querySelectorAll('.cat-card').forEach(card =>
      card.classList.toggle('active', (card.getAttribute('href') || '') === 'listings.html'));
    applyFilters();
  };

  // 전체 매물
  document.querySelectorAll('.lp-cat-all').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      clearCategoryGroup();
      setSidebarActive(el);
    });
  });

  // 큰 카테고리 — 해당 그룹 전체 표시 + 하위 선택 해제 + 하위 메뉴 펼침(다른 그룹은 접힘)
  document.querySelectorAll('.lp-cat-group-toggle').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      selectCategoryGroup(el.dataset.group);
      setSidebarActive(el);
    });
  });

  // 작은 카테고리 — 그룹의 하위 매칭함수 적용(부모 그룹은 펼쳐진 채 유지)
  document.querySelectorAll('.lp-cat-sub-item').forEach(el => {
    el.addEventListener('click', () => {
      const groupKey = el.dataset.group;
      const childKey = el.dataset.child;
      const group = LP_CATEGORY_TREE.find(g => g.key === groupKey);
      const child = group?.children.find(c => c.key === childKey);
      flt.sidebarMatch = child ? child.match : null;
      syncFormCatSelect(groupKey);
      setSidebarSpecialtyTitle(groupKey);
      setSidebarActive(el);
      applyFilters();
    });
  });

  // ── 오버레이 검색 폼 ──
  filterForm.addEventListener('submit', e => {
    e.preventDefault();
    const kwInput = document.getElementById('kwInput');
    flt.kw       = (kwInput?.value || '').trim().toLowerCase();
    flt.formDeal = document.getElementById('formDealSelect')?.value || '';
    flt.minPrice = document.getElementById('minPriceInput')?.value || '';
    flt.maxPrice = document.getElementById('maxPriceInput')?.value || '';
    flt.minAreaPy = document.getElementById('minAreaInput')?.value || '';
    flt.maxAreaPy = document.getElementById('maxAreaInput')?.value || '';
    // 상단 검색의 "매물종류"도 사이드바·URL 복원과 동일한 LP_CATEGORY_TREE 매칭 규칙을 사용한다.
    // (예전에는 category1 단순 일치만 사용해, 건물·빌딩 선택 시 상가주택/다가구주택이 섞여 나오거나
    //  주거용 선택 시 단독전원주택·건물빌딩(상가주택/다가구주택) 매물이 누락되는 문제가 있었다.)
    const rawFormCat = document.getElementById('formCatSelect')?.value || '';
    flt.formCat = '';
    let formGroupKey = '';
    if (rawFormCat) {
      formGroupKey = CAT1_TO_LP_GROUP[rawFormCat] || rawFormCat;
      const group = LP_CATEGORY_TREE.find(g => g.key === formGroupKey);
      flt.sidebarMatch = group ? group.match : (i => getCategory1(i) === rawFormCat);
    } else {
      flt.sidebarMatch = null;
    }
    setSidebarSpecialtyTitle(formGroupKey);
    applyFilters();
  });
  document.getElementById('filterResetBtn')?.addEventListener('click', () => {
    Object.assign(flt, { cat: '', deal: '', kw: '', formCat: '', formDeal: '', minPrice: '', maxPrice: '', minAreaPy: '', maxAreaPy: '', sidebarMatch: null });
    filterForm.reset();
    setSidebarSpecialtyTitle('');
    document.querySelectorAll('.lp-cat-item').forEach(x =>
      x.classList.toggle('active', x.dataset.cat === ''));
    setSortMode('date');
  });

  // ── 사이드바 상담신청 폼 제거됨 — contact.html로 이동 ──

  // ── 전체 매물 보기 버튼 (패널 하단) ──
  document.getElementById('btnScrollToAll')?.addEventListener('click', () => {
    document.getElementById('lp-bottom')?.scrollIntoView({ behavior: 'smooth' });
  });

  // ── 하단 카테고리 카드 클릭 이벤트 바인딩 ──
  // href에 ?category=가 있는 경우에만 인터셉트(인페이지 카테고리뷰)하고,
  // 그 외(예: factory-warehouse.html 같은 실제 페이지 링크)는 기본 이동 동작을 그대로 둔다.
  document.querySelectorAll('.cat-card').forEach(card => {
    card.addEventListener('click', e => {
      const href = card.getAttribute('href') || '';
      const path = href.split('?')[0];
      const hrefToGroup = {
        'factory-warehouse.html': '공장창고',
        'commercial-office.html': '상가사무실',
        'land.html': '토지',
        'residential.html': '주거용',
        'building.html': '건물빌딩',
      };
      if (href === 'listings.html') {
        e.preventDefault();
        clearCategoryGroup();
        return;
      }
      if (hrefToGroup[path]) {
        e.preventDefault();
        selectCategoryGroup(hrefToGroup[path]);
        return;
      }
      const m = href.match(/[?&]category=([^&]+)/);
      if (m) {
        e.preventDefault();
        // URL 값(공장창고, 상가사무실, 토지, 주거용, 단독전원주택, 건물빌딩)을 category1 키로 정규화
        const cat = normalizeCategoryParam(decodeURIComponent(m[1]));
        renderCategoryPanel(cat);
      }
    });
  });

  // ── URL 파라미터 ──
  // ?id= 는 위에서 이미 listing-detail.html로 리다이렉트 처리했으므로 여기서는 다루지 않는다.
  const urlParams = new URLSearchParams(window.location.search);
  const urlCatRaw = urlParams.get('category');
  // urlCat 을 블록 밖에서도 참조할 수 있도록 함수 스코프에 선언
  const urlCat = urlCatRaw ? normalizeCategoryParam(urlCatRaw) : '';
  // 전문관 페이지(factory-warehouse.html 등)는 body[data-default-category]로 기본 카테고리를 지정한다.
  // URL의 ?category= 파라미터가 있으면 그 값이 우선한다.
  const defaultCatRaw = document.body.dataset.defaultCategory || '';
  const initialCat = urlCat || (defaultCatRaw ? normalizeCategoryParam(defaultCatRaw) : '');
  if (initialCat) {
    // 사이드바 active 상태 (레거시 .lp-cat-item — 현재 HTML에는 없음)
    document.querySelectorAll('.lp-cat-item').forEach(el => {
      el.classList.toggle('active', el.dataset.cat === initialCat);
    });
    // initialCat(매물관리 원본 category1, 예: 단독전원주택)을 사이드바 그룹 키로 매핑해
    // LP_CATEGORY_TREE의 매칭함수를 그대로 적용한다(주거용 통합 그룹 등도 올바르게 복원됨).
    const initialGroupKey = CAT1_TO_LP_GROUP[initialCat] || initialCat;
    const initialGroup = LP_CATEGORY_TREE.find(g => g.key === initialGroupKey);
    if (initialGroup) {
      flt.sidebarMatch = initialGroup.match;
      const catSel = document.getElementById('formCatSelect');
      if (catSel) catSel.value = initialGroupKey;
      setSidebarSpecialtyTitle(initialGroupKey);
      document.querySelectorAll('.lp-cat-group').forEach(g =>
        g.classList.toggle('open', g.dataset.group === initialGroupKey));
      const initialToggle = document.querySelector(`.lp-cat-group-toggle[data-group="${initialGroupKey}"]`);
      document.querySelectorAll('.lp-catlist-item.active, .lp-cat-sub-item.active')
        .forEach(x => x.classList.remove('active'));
      initialToggle?.classList.add('active');
    } else {
      flt.cat = initialCat;
    }
  }

  // 초기 렌더 (Supabase 로드 후 renderSpecialPanels가 채움)

  (async () => {
    const cardsEl = document.getElementById('listingCards');
    if (cardsEl) cardsEl.innerHTML = '<div class="lp-empty" style="grid-column:1/-1;">매물 목록을 불러오는 중...</div>';
    try {
      _listings = await readPublicListingsFromSupabase();
    } catch (err) {
      console.error('[Supabase] 매물 조회 오류 — 원인:', err?.code || err?.message || err);
      console.warn('[Supabase] Supabase 보안 규칙에서 비인증 읽기를 허용했는지 확인하세요.');
      _dataLoadFailed=true;
      if(cardsEl)cardsEl.innerHTML='<div class="lp-empty" role="status" style="grid-column:1/-1;">'+listingLoadingMessage()+'</div>';
      const panel=document.getElementById('lpPanel');if(panel)panel.textContent=listingLoadingMessage();
      return;
    }
    _dataReady = true;
    console.log('[Supabase] 로드 완료 | 공개 매물수:', _listings.length);
    // Public inventory loaded successfully; only now calculate counts.
    applyFilters();
    _tryShowMarkers();
    if (urlCat) renderCategoryPanel(urlCat);
  })();
};

// ─────────────────────────────────────────────
// index.html
// ─────────────────────────────────────────────
const setupHomePage = () => {
  // 첫 화면 오른쪽 "흩어진 카드 덱" — 대표추천 → 추천매물 → 최근 등록 순으로 8장
  setupHomeHeroDeck();
};

const setupHomeHeroDeck = async () => {
  const wrap  = document.getElementById('heroDeck');
  const stage = document.getElementById('heroDeckStage');
  if (!wrap || !stage) return;

  let items = [];
  try {
    items = await readPublicListingsFromSupabase();
  } catch (err) {
    console.warn('hero deck: listings unavailable', err);
    return;
  }
  const done = i => i.is_completed === true || i.status === 'done' || i.status === '거래완료';
  const rank = i => {
    const pin = Number(i.pinSlot || 0);
    if (pin === 1 || pin === 2) return pin;            // 대표추천 1, 2
    if (hasPromotionSticker(i, '추천매물')) return 3;   // 추천매물
    return 4;                                          // 최근 등록
  };
  const created = i => (i.createdAt ? new Date(i.createdAt).getTime() : 0);
  const list = items
    .filter(i => !done(i))
    .sort((a, b) => (rank(a) - rank(b)) || (created(b) - created(a)))
    .slice(0, 8);
  if (list.length < 2) return;

  const N = list.length;
  const isMobile = () => window.matchMedia('(max-width: 768px)').matches;
  const plain = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.replace(/\s+/g, ' ').trim(); };

  const cardHTML = (item, i) => {
    const pin = Number(item.pinSlot || 0);
    const badge = (pin === 1 || pin === 2)
      ? '<span class="hdc-badge hdc-badge--pin">대표추천</span>'
      : hasPromotionSticker(item, '추천매물') ? '<span class="hdc-badge">추천매물</span>'
      : (created(item) && Date.now() - created(item) < 7 * 86400000) ? '<span class="hdc-badge">NEW</span>' : '';
    const deal = item.dealType || '';
    const dealCls = (deal === '월세' || deal === '임대' || deal === '전세') ? ' hdc-deal--rent' : '';
    const no = getShortListingNo(item);
    const area = plain(getCardAreaHTML(item));
    const addr = getDisplayAddress(item) || '';
    const meta = [addr, area].filter(Boolean).join(' · ');
    const title = item.title || '(제목 없음)';
    const fallback = getDefaultImageByCategory(getCategory1(item));
    return `<a class="hero-deck-card" href="listing-detail.html?id=${encodeURIComponent(item.id)}" data-i="${i}" aria-label="${escapeHTML(title)}">
      <img src="${escapeHTML(getThumbnail(item))}" alt="${escapeHTML(title)}" ${i < 2 ? '' : 'loading="lazy"'} onerror="this.onerror=null;this.src='${fallback}';" />
      ${badge}
      <span class="hdc-mark">HITOP REALTY</span>
      <span class="hdc-body">
        <span class="hdc-kind">${escapeHTML(getPropertyTypeLabel(item))}${no ? ` · No. ${escapeHTML(no)}` : ''}</span>
        <span class="hdc-title">${escapeHTML(title)}</span>
        <span class="hdc-price">${deal ? `<span class="hdc-deal${dealCls}">${escapeHTML(deal)}</span>` : ''}<b>${escapeHTML(formatPropertyPrice(item))}</b></span>
        ${meta ? `<span class="hdc-meta">${escapeHTML(meta)}</span>` : ''}
        <span class="hdc-more">매물 자세히 보기 →</span>
      </span>
    </a>`;
  };
  stage.innerHTML = list.map(cardHTML).join('');
  const cards = [...stage.querySelectorAll('.hero-deck-card')];

  const dotsEl = document.getElementById('heroDeckDots');
  if (dotsEl) dotsEl.innerHTML = list.map((_, i) => `<button type="button" class="hero-deck-dot" aria-label="${i + 1}번째 매물"></button>`).join('');
  const dots = dotsEl ? [...dotsEl.querySelectorAll('.hero-deck-dot')] : [];
  const nowEl = document.getElementById('heroDeckNow');
  const totEl = document.getElementById('heroDeckTotal');
  if (totEl) totEl.textContent = String(N).padStart(2, '0');

  // 카드 위치: 0 = 맨 앞, 1~3 = 뒤에 비스듬히 쌓인 카드, N-1 = 방금 넘어간 카드(왼쪽으로 날아감)
  const pose = (pos) => {
    const m = isMobile();
    const P = m
      ? [['9px, 6px', '3deg'], ['-8px, 9px', '-4deg'], ['12px, 12px', '6deg'], ['-125%, -24px', '-14deg'], '12px']
      : [['15px, 10px', '3deg'], ['-13px, 15px', '-4deg'], ['20px, 20px', '6deg'], ['-125%, -40px', '-14deg'], '20px'];
    if (pos === 0) return ['translate(0, 0) rotate(0deg) scale(1)', 1, 'none', 10, 'auto'];
    if (pos === 1 && N > 2) return [`translate(${P[0][0]}) rotate(${P[0][1]}) scale(.97)`, 1, 'brightness(.86)', 9, 'auto'];
    if (pos === 2 && N > 3) return [`translate(${P[1][0]}) rotate(${P[1][1]}) scale(.95)`, 1, 'brightness(.74)', 8, 'auto'];
    if (pos === 3 && N > 4) return [`translate(${P[2][0]}) rotate(${P[2][1]}) scale(.93)`, .9, 'brightness(.62)', 7, 'auto'];
    if (pos === N - 1) return [`translate(${P[3][0]}) rotate(${P[3][1]}) scale(.95)`, 0, 'none', 11, 'none'];
    return [`translate(0, ${P[4]}) rotate(-2deg) scale(.9)`, 0, 'brightness(.6)', 6, 'none'];
  };

  let idx = 0;
  const render = () => {
    cards.forEach((card, i) => {
      const pos = (i - idx + N) % N;
      const [tf, op, fl, z, pe] = pose(pos);
      card.style.transform = tf;
      card.style.opacity = op;
      card.style.filter = fl;
      card.style.zIndex = z;
      card.style.pointerEvents = pe;
      card.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
      card.tabIndex = pos === 0 ? 0 : -1;
    });
    dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
    if (nowEl) nowEl.textContent = String(idx + 1).padStart(2, '0');
  };
  const go = (d) => { idx = (idx + d + N) % N; render(); };

  // 뒤에 보이는 카드를 누르면 그 카드가 앞으로 나온다 (맨 앞 카드는 상세페이지로 이동)
  cards.forEach((card, i) => card.addEventListener('click', (e) => {
    if (i !== idx) { e.preventDefault(); idx = i; render(); restart(); }
  }));
  dots.forEach((d, i) => d.addEventListener('click', () => { idx = i; render(); restart(); }));
  document.getElementById('heroDeckPrev')?.addEventListener('click', () => { go(-1); restart(); });
  document.getElementById('heroDeckNext')?.addEventListener('click', () => { go(1); restart(); });

  // 5초마다 자동으로 넘김, 마우스를 올리면 멈춤
  let timer = null, paused = false;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const restart = () => {
    clearInterval(timer);
    if (!reduce) timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, 5000);
  };
  stage.addEventListener('mouseenter', () => { paused = true; });
  stage.addEventListener('mouseleave', () => { paused = false; });

  // 휴대폰: 옆으로 밀어서 넘기기
  let sx = 0, sy = 0, swiping = false, justSwiped = false;
  stage.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; swiping = true; paused = true; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    paused = false;
    if (!swiping) return; swiping = false;
    const t = e.changedTouches[0]; const dx = t.clientX - sx; const dy = t.clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      go(dx < 0 ? 1 : -1); restart();
      justSwiped = true; setTimeout(() => { justSwiped = false; }, 400);
    }
  }, { passive: true });
  // 스와이프 직후 앞 카드가 눌린 것으로 처리되지 않도록
  stage.addEventListener('click', (e) => { if (justSwiped) { e.preventDefault(); e.stopPropagation(); } }, true);

  window.addEventListener('resize', render);
  wrap.hidden = false;
  render();
  restart();
};

// ─────────────────────────────────────────────
// admin.html — 통합 관리자 대시보드 v2
// ─────────────────────────────────────────────
const setupAdminDashboard = () => {
  if (!requireAdminLogin()) return;

  const listEl = document.getElementById('adminListWrap');
  if (!listEl) return;

  let sortMode = 'date';
  let filterCat = '', filterDeal = '', filterKw = '';
  let filtered = [];
  let _allListings = [];

  // ── 필드 헬퍼 (신·구 호환) ──
  const isCompleted = i => i.is_completed === true || i.status === 'done' || i.status === '거래완료';
  const isRec       = i => hasPromotionSticker(i, '추천매물');
  const isNew       = i => i.is_new === true;
  const getPropNo   = i => i.property_number || i.listingNo || '-';

  // ── 통계 업데이트 ──
  const updateStats = () => {
    const all  = _allListings;
    const done = all.filter(isCompleted).length;
    const rec  = all.filter(isRec).length;
    const urgent = all.filter(i => hasPromotionSticker(i, '급매물')).length; // 급매물 수 계산 지원
    const set  = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('statTotal',       all.length);
    set('statPublic',      all.length - done);
    set('statDone',        done);
    set('statRecommended', rec);
  };

  // ── 목록 렌더 ──
  const renderList = () => {
    listEl.innerHTML = filtered.length
      ? filtered.map(item => {
          const done  = isCompleted(item);
          const rec   = isRec(item);
          const isnew = isNew(item);
          const pin   = item.pinSlot || 0;
          const thumb = getThumbnail(item);
          const price = getMainPrice(item);
          const propNo = getPropNo(item);
          const date  = (item.createdAt || '').slice(0, 10) || '-';
          return `
            <article class="adm-item${done ? ' adm-item-done' : ''}" data-id="${item.id}">
              ${thumb ? `
              <div class="adm-item-img${done ? ' adm-img-done' : ''}">
                <img src="${thumb}" alt="${item.title}" onerror="this.style.display='none'" />
                ${done ? '<div class="adm-done-badge">거래완료</div>' : ''}
                ${pin > 0 ? `<span class="adm-rec-ribbon">📌 상단${pin}</span>` : rec ? '<span class="adm-rec-ribbon">⭐ 추천</span>' : ''}
                ${isnew ? '<span class="adm-new-ribbon">🔥 최신</span>' : ''}
              </div>` : ''}
              <div class="adm-item-body">
                <div class="adm-item-row1">
                  <span class="adm-item-no">${propNo}</span>
                  <span class="adm-item-type">${getPropertyTypeLabel(item)}</span>
                  <span class="adm-item-deal">${item.dealType || '-'}</span>
                  <span class="adm-item-date">${date}</span>
                </div>
                <div class="adm-item-title">${item.title}</div>
                <div class="adm-item-info">${[getAdminAddressSummary(item), formatPropertyPrice(item), `${formatAreaNumber(item.area || 0)}㎡`, getParkingText(item) !== '-' ? `주차 ${getParkingText(item)}` : ''].filter(Boolean).join(' · ')}</div>
                <div class="adm-card-actions">
                  <div class="adm-card-actions-left">
                    <a href="admin-register.html?edit=${item.id}" class="adm-btn adm-btn-edit" style="text-decoration:none;">✏️ 수정</a>
                    <button class="adm-btn adm-btn-hp" data-action="prefill" data-id="${item.id}" type="button">🏠 홈페이지</button>
                    <button class="adm-btn adm-btn-done${done?' done-active':''}" data-action="done" data-id="${item.id}" type="button">${done?'↩ 완료취소':'✅ 거래완료'}</button>
                    <button class="adm-btn adm-btn-del" data-action="delete" data-id="${item.id}" type="button">🗑 삭제</button>
                  </div>
                  <div class="adm-card-actions-right">
                    <button class="adm-btn adm-btn-sm adm-btn-rec${rec?' rec-active':''}" data-action="recommend" data-id="${item.id}" type="button">⭐ 추천</button>
                    <button class="adm-btn adm-btn-sm adm-btn-pin1${pin===1?' pin-active':''}" data-action="pin1" data-id="${item.id}" type="button">📌 상단1</button>
                    <button class="adm-btn adm-btn-sm adm-btn-pin2${pin===2?' pin-active':''}" data-action="pin2" data-id="${item.id}" type="button">📌 상단2</button>
                    <button class="adm-btn adm-btn-sm adm-btn-unpin" data-action="unpin" data-id="${item.id}" type="button">해제</button>
                  </div>
                </div>
              </div>
            </article>`;
        }).join('')
      : '<p style="padding:24px;color:#999;">조건에 맞는 매물이 없습니다.</p>';
  };

  // ── 필터 적용 ──
  const applyFilters = () => {
    let listings = [..._allListings];
    if (filterCat)  listings = listings.filter(i => getCategory1(i) === filterCat);
    if (filterDeal) listings = listings.filter(i => i.dealType === filterDeal);
    if (filterKw) {
      const kw = filterKw.toLowerCase();
      listings = listings.filter(i =>
        (i.title || '').toLowerCase().includes(kw) ||
        getPublicAddress(i).toLowerCase().includes(kw) ||
        getMapSearchAddress(i).toLowerCase().includes(kw) ||
        getPrivateDetailAddress(i).toLowerCase().includes(kw)
      );
    }
    if (sortMode === 'price') listings.sort((a, b) => Number(getMainPrice(b)) - Number(getMainPrice(a)));
    else listings.sort((a, b) => (b.createdAt || b.id || '').localeCompare(a.createdAt || a.id || ''));
    filtered = listings;
    renderList();
    updateStats();
    const tc = document.getElementById('adminTotalCount');
    if (tc) tc.textContent = `총 ${listings.length}개`;
  };

  // ── 검색·필터 이벤트 ──
  document.getElementById('adminSearchBtn')?.addEventListener('click', () => {
    filterKw = (document.getElementById('adminSearchKw')?.value || '').trim();
    applyFilters();
  });
  document.getElementById('adminSearchKw')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { filterKw = e.target.value.trim(); applyFilters(); }
  });
  document.getElementById('adminFilterCat')?.addEventListener('change', e => {
    filterCat = e.target.value; applyFilters();
  });
  document.getElementById('adminFilterDeal')?.addEventListener('change', e => {
    filterDeal = e.target.value; applyFilters();
  });
  document.getElementById('adminResetBtn')?.addEventListener('click', () => {
    filterCat = ''; filterDeal = ''; filterKw = '';
    const fc = document.getElementById('adminFilterCat'); if (fc) fc.value = '';
    const fd = document.getElementById('adminFilterDeal'); if (fd) fd.value = '';
    const fk = document.getElementById('adminSearchKw'); if (fk) fk.value = '';
    applyFilters();
  });

  document.getElementById('adminSortDate')?.addEventListener('click', () => {
    sortMode = 'date';
    document.getElementById('adminSortDate')?.classList.add('active');
    document.getElementById('adminSortPrice')?.classList.remove('active');
    applyFilters();
  });
  document.getElementById('adminSortPrice')?.addEventListener('click', () => {
    sortMode = 'price';
    document.getElementById('adminSortPrice')?.classList.add('active');
    document.getElementById('adminSortDate')?.classList.remove('active');
    applyFilters();
  });

  // ── 핀/추천 업데이트 (partial update) ──
  const updatePinRecommend = async (id, pinSlot, makeRec) => {
    try {
      const isAuthed = await waitForAdminAuth();
      if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
      const item = _allListings.find(i => i.id === id);
      if (!item) return;
      let newStickers = [...(item.stickers || [])];
      if (makeRec && !newStickers.includes('추천매물')) newStickers.push('추천매물');
      else if (!makeRec) newStickers = newStickers.filter(s => s !== '추천매물');
      if (pinSlot > 0) {
        const toUnpin = _allListings.find(i => i.id !== id && (i.pinSlot || 0) === pinSlot);
        if (toUnpin) {
          await updateListingInSupabase(toUnpin.id, { pinSlot: 0 });
          _allListings = _allListings.map(i => i.id === toUnpin.id ? { ...i, pinSlot: 0 } : i);
        }
      }
      await updateListingInSupabase(id, { stickers: newStickers, pinSlot });
      _allListings = _allListings.map(i => i.id === id ? { ...i, pinSlot, stickers: newStickers } : i);
      applyFilters();
    } catch(err) {
      const msg = err?.message || err?.details || err?.hint || err?.code || String(err);
      console.error('핀/추천 처리 오류:', msg, err);
      alert('처리 중 오류: ' + msg);
    }
  };

  // ── 대시보드 버튼 핸들러 (홈페이지·거래완료·삭제·핀·추천) ──
  listEl.addEventListener('click', e => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'prefill') {
      window.location.href = `admin-register.html?prefill=${id}`;
      return;
    }
    if (action === 'recommend') {
      const item = _allListings.find(i => i.id === id);
      if (!item) return;
      const isCurrentlyRec = hasPromotionSticker(item, '추천매물');
      (async () => { await updatePinRecommend(id, item.pinSlot || 0, !isCurrentlyRec); })();
      return;
    }
    if (action === 'pin1') { (async () => { await updatePinRecommend(id, 1, true); })(); return; }
    if (action === 'pin2') { (async () => { await updatePinRecommend(id, 2, true); })(); return; }
    if (action === 'unpin') { (async () => { await updatePinRecommend(id, 0, false); })(); return; }
    if (action === 'done') {
      const newStatus = (_allListings.find(i => i.id === id)?.status === 'done') ? '' : 'done';
      const doneMsg = newStatus === 'done' ? '이 매물을 거래완료로 변경하시겠습니까?' : '거래완료를 취소하시겠습니까?';
      if (!confirm(doneMsg)) return;
      (async () => {
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await updateListingInSupabase(id, { status: newStatus });
          _allListings = _allListings.map(i => i.id === id ? { ...i, status: newStatus } : i);
          applyFilters();
        } catch (err) {
          console.error('거래완료 처리 오류:', err);
          alert('거래완료 처리 중 오류가 발생했습니다.');
        }
      })();
    }
    if (action === 'delete') {
      if (!confirm('정말 이 매물을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.')) return;
      (async () => {
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await deleteListingFromSupabase(id);
          _allListings = _allListings.filter(i => i.id !== id);
          alert('삭제되었습니다.');
          applyFilters();
        } catch (err) {
          console.error('매물 삭제 오류:', err);
          alert('매물 삭제 중 오류가 발생했습니다.');
        }
      })();
    }
  });

  (async () => {
    listEl.innerHTML = '<p style="padding:24px;color:#999;">대시보드 데이터를 불러오는 중...</p>';
    try {
      const isAuthed = await waitForAdminAuth();
      if (!isAuthed) {
        listEl.innerHTML = '<p style="padding:24px;color:#e53e3e;">관리자 인증이 완료되지 않았습니다.</p>';
        return;
      }
      _allListings = await readListingsFromSupabase({ publicOnly: true });
      applyFilters();
    } catch (err) {
      console.error('Supabase 대시보드 매물 조회 오류:', err);
      listEl.innerHTML = '<p style="padding:24px;color:#e53e3e;">대시보드 데이터를 불러오지 못했습니다.</p>';
    }
  })();
};

// ─────────────────────────────────────────────
// Supabase Storage 이미지 업로드 헬퍼
// bucket: listing-images (Public)
// 경로:   listings/{listingNo}/{timestamp}_{filename}
// ─────────────────────────────────────────────
async function uploadListingImage(file, listingNo = '') {
  const { supabase, LISTING_IMAGES_BUCKET } = await _supabaseCfg();

  // 파일명 안전하게 처리 (한글·특수문자 제거)
  const safeFname  = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder     = listingNo ? `listings/${listingNo}` : 'listings/temp';
  const uploadPath = `${folder}/${Date.now()}_${safeFname}`;

  const { data, error } = await supabase.storage
    .from(LISTING_IMAGES_BUCKET)
    .upload(uploadPath, file, { upsert: false, contentType: file.type });

  if (error) throw new Error(error.message);

  const { data: { publicUrl } } = supabase.storage
    .from(LISTING_IMAGES_BUCKET)
    .getPublicUrl(data.path);

  return publicUrl;
}

// ─────────────────────────────────────────────
// admin-register.html
// ─────────────────────────────────────────────
const setupAdminRegister = () => {
  if (!requireAdminLogin()) return;
  const form = document.getElementById('adminForm');
  if (!form) return;
  const setupAddressSplitFields = () => {
    let publicInput = form.elements['publicAddress'];
    let mapInput = form.elements['mapAddress'];
    let privateInput = form.elements['privateDetailAddress'];
    let legacyAddress = form.elements['address'];
    let legacyDisplay = form.elements['displayAddress'];

    if (!publicInput && legacyDisplay) {
      legacyDisplay.name = 'publicAddress';
      legacyDisplay.placeholder = '예: 파주시 동패동';
      legacyDisplay.required = true;
      publicInput = legacyDisplay;
      const label = publicInput.closest('.form-group')?.querySelector('.form-label');
      if (label) label.innerHTML = '공개주소 <span class="form-hint">(고객 표시)</span>';
    }

    if (!mapInput && legacyAddress) {
      legacyAddress.name = 'mapAddress';
      legacyAddress.placeholder = '예: 파주시 동패동 2075';
      legacyAddress.required = true;
      mapInput = legacyAddress;
      const label = mapInput.closest('.form-group')?.querySelector('.form-label');
      if (label) label.innerHTML = '지도검색주소 <span class="form-hint">/ 비공개</span>';
    }

    if (publicInput && mapInput) {
      const row = mapInput.closest('.form-row-half') || mapInput.closest('.form-row-thirds');
      if (row) row.classList.replace('form-row-half', 'form-row-thirds');
      if (row && publicInput.closest('.form-group') && mapInput.closest('.form-group')) {
        row.insertBefore(publicInput.closest('.form-group'), mapInput.closest('.form-group'));
      }
      if (!privateInput) {
        const group = document.createElement('div');
        group.className = 'form-group';
        group.style.marginBottom = '0';
        group.innerHTML = '<label class="form-label">상세주소·동호수 <span class="form-hint">/ 비공개</span></label><input name="privateDetailAddress" placeholder="예: 115동 1층, 상가 101호" />';
        row?.appendChild(group);
        privateInput = form.elements['privateDetailAddress'];
      }
    }

    if (!form.elements['address']) {
      const hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = 'address';
      form.appendChild(hidden);
    }
    if (!form.elements['displayAddress']) {
      const hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = 'displayAddress';
      form.appendChild(hidden);
    }
  };
  setupAddressSplitFields();
  const imageContainer = document.getElementById('imageUrlContainer');
  const addImageBtn    = document.getElementById('addImageBtn');
  const MAX_IMAGES     = 5;
  let isEditMode           = false;
  let importedLegacyDesc   = '';

  // Drive 링크 여부 판별
  const isDriveUrl = (url) => url && String(url).includes('drive.google.com');
  // Supabase public URL 여부 판별
  const isSupabaseUrl = (url) => url && String(url).includes('supabase.co/storage');

  const addImageRow = (value = '') => {
    if (!imageContainer) return;
    if (imageContainer.querySelectorAll('.image-url-row').length >= MAX_IMAGES) return;
    const count = imageContainer.querySelectorAll('.image-url-row').length;
    const row = document.createElement('div');
    row.className = 'image-url-row';

    // ① 썸네일 미리보기 (업로드 성공 후 표시)
    const thumb = document.createElement('img');
    thumb.className = 'img-thumb hidden';
    thumb.alt = '미리보기';

    // ② URL 입력창 (읽기전용 — 직접 편집 차단, 파일업로드로만 값 변경)
    const input = document.createElement('input');
    input.name = 'imageUrls'; input.type = 'url';
    input.placeholder = `📎 파일을 선택하면 자동으로 업로드됩니다 (${count + 1}번)`;
    input.value = value;
    input.readOnly = true;
    input.style.cursor = 'default';
    input.style.background = '#f8f8f8';

    // ③ 파일 업로드 버튼 → Supabase Storage 업로드
    const fileLabel = document.createElement('label');
    fileLabel.className = 'btn btn-outline btn-sm img-file-label';
    fileLabel.title = 'Supabase Storage에 업로드';
    fileLabel.innerHTML = '📎 파일 선택';
    const fileInput = document.createElement('input');
    fileInput.type = 'file'; fileInput.accept = 'image/*'; fileInput.style.display = 'none';
    fileLabel.appendChild(fileInput);

    // ④ 업로드 상태 / Drive 경고 표시
    const statusEl = document.createElement('span');
    statusEl.className = 'img-upload-status';

    // Drive 링크가 기존값으로 들어온 경우 → 경고 표시, 미리보기는 변환 URL로
    if (value && isDriveUrl(value)) {
      const previewUrl = normalizeImageUrl(value);
      thumb.src = previewUrl; thumb.classList.remove('hidden');
      statusEl.textContent = '⚠️ Google Drive 링크 — 파일을 다시 업로드해 주세요';
      statusEl.className = 'img-upload-status error';
      // input 값은 비워서 저장 시 Drive 링크가 들어가지 않게 함
      input.value = '';
      // 원본 Drive URL을 data 속성에만 보관 (참고용)
      input.dataset.driveUrl = value;
    } else if (value) {
      thumb.src = value; thumb.classList.remove('hidden');
      statusEl.textContent = '✅ 저장된 이미지';
      statusEl.className = 'img-upload-status done';
    }

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      statusEl.textContent = '⏳ 업로드 중…';
      statusEl.className = 'img-upload-status uploading';
      fileLabel.classList.add('disabled');
      try {
        const listingNo = form.elements['listingNo']?.value?.trim() || '';
        const url = await uploadListingImage(file, listingNo);
        // 업로드 성공 → Supabase URL로 input 값 교체, Drive 경고 제거
        input.value = url;
        delete input.dataset.driveUrl;
        fileLabel.classList.remove('disabled');
        statusEl.textContent = '✅ 업로드 완료'; statusEl.className = 'img-upload-status done';
        thumb.src = url; thumb.classList.remove('hidden');
        console.log('[IMAGE UPLOAD]', url);
      } catch (err) {
        fileLabel.classList.remove('disabled');
        const msg = err.message || '';
        let friendly = '업로드 실패 — 다시 시도해주세요.';
        if (msg.includes('row-level security') || msg.includes('violates row') || msg.includes('security policy'))
          friendly = '사진 업로드 권한 오류입니다. 관리자에게 문의하거나 페이지를 새로고침 후 다시 시도해주세요.';
        else if (msg.includes('unauthorized') || msg.includes('403'))
          friendly = '업로드 권한이 없습니다. 관리자 로그인 상태를 확인해주세요.';
        else if (msg.includes('size') || msg.includes('too large'))
          friendly = '파일 크기가 너무 큽니다. 5MB 이하 이미지를 사용해주세요.';
        statusEl.textContent = '❌ ' + friendly;
        statusEl.className = 'img-upload-status error';
        console.error('[Storage 업로드 오류]', err.message || err);
      }
      fileInput.value = '';
    });

    // ⑤ 삭제 버튼
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button'; removeBtn.className = 'btn btn-outline img-remove-btn';
    removeBtn.textContent = '삭제';
    removeBtn.addEventListener('click', () => {
      if (imageContainer.querySelectorAll('.image-url-row').length > 1) row.remove();
      else { input.value = ''; delete input.dataset.driveUrl; statusEl.textContent = ''; thumb.classList.add('hidden'); statusEl.className = 'img-upload-status'; }
    });

    row.appendChild(thumb);
    row.appendChild(input);
    row.appendChild(fileLabel);
    row.appendChild(statusEl);
    row.appendChild(removeBtn);
    imageContainer.appendChild(row);
  };

  const resetImageFields = () => { if(imageContainer){imageContainer.innerHTML=''; addImageRow();} };
  resetImageFields();
  addImageBtn?.addEventListener('click', () => addImageRow());

  // 매물번호 자동생성
  const updateListingNo = () => {
    if (isEditMode) return;
    const cat1 = form.elements['category1']?.value;
    const noDisplay = document.getElementById('listingNoDisplay');
    const noInput   = form.elements['listingNo'];
    if (cat1) { const no=getNextListingNo(); if(noDisplay)noDisplay.textContent=no; if(noInput)noInput.value=no; }
    else { if(noDisplay)noDisplay.textContent='-'; if(noInput)noInput.value=''; }
  };

  // ── category2 옵션 동적 업데이트 ──
  const syncCategory2 = () => {
    const cat1 = form.elements['category1']?.value || '';
    const cat2El = document.getElementById('cat2Select');
    if (!cat2El) return;
    cat2El.innerHTML = '<option value="">2차 선택</option>';
    const opts = CATEGORY_MAP[cat1] || [];
    opts.forEach(v => {
      const o = document.createElement('option');
      o.value = v; o.textContent = v;
      cat2El.appendChild(o);
    });
    // 토지는 cat2 자동선택
    if (opts.length === 1) cat2El.value = opts[0];
  };

  // ── 카테고리별 섹션 표시/숨김 + disable 관리 ──
  // disabled 사용: FormData는 disabled 필드를 제출하지 않으므로
  // 중복 name 필드(floorInfo, unitNumber 등)의 충돌을 방지한다.
  const setSection = (el, show) => {
    if (!el) return;
    el.classList.toggle('hidden', !show);
    el.querySelectorAll('input, select, textarea').forEach(inp => {
      // hidden type 제외 (값만 보유용)
      if (inp.type !== 'hidden') inp.disabled = !show;
    });
  };

  const syncFormByCategory = () => {
    const cat1 = form.elements['category1']?.value || '';
    const cat2 = form.elements['category2']?.value || '';

    // 면적 블록
    const blkLand      = form.querySelector('.area-blk-land');
    const blkExclusive = form.querySelector('.area-blk-exclusive');
    const blkBuilding  = form.querySelector('.area-blk-building');

    // 추가정보 섹션
    const detailCommercial = form.querySelector('.detail-commercial');
    const detailOfficetel  = form.querySelector('.detail-officetel');
    const detailApt        = form.querySelector('.detail-apt');

    const isLand      = cat1 === '토지';
    const isBuilding  = cat1 === '공장창고' || cat1 === '단독전원주택' || cat1 === '건물빌딩';
    const isExclusive = cat1 === '상가사무실' || cat1 === '주거용';
    const isCommercial = cat1 === '공장창고' || cat1 === '상가사무실' || cat1 === '건물빌딩';
    const isOfficetel = cat1 === '주거용' && cat2 === '오피스텔';
    const isApt       = cat1 === '주거용' && cat2 === '아파트';

    setSection(blkLand,      isLand);
    setSection(blkExclusive, isExclusive);
    setSection(blkBuilding,  isBuilding);
    setSection(detailCommercial, isCommercial);
    setSection(detailOfficetel,  isOfficetel);
    setSection(detailApt,        isApt);

    // hiddenPropertyType 자동 설정
    const hiddenPt = form.elements['propertyType'];
    if (hiddenPt && cat1) hiddenPt.value = derivePropertyType(cat1, cat2);
  };

  // category1 변경 핸들러
  const cat1El = document.getElementById('cat1Select');
  if (cat1El) {
    cat1El.addEventListener('change', () => {
      syncCategory2();
      if (!isEditMode) {
        const saved1 = cat1El.value;
        form.reset();
        form.elements['id'].value = '';
        cat1El.value = saved1;
        syncCategory2();
        resetImageFields();
        const py=document.getElementById('areaPyeong'); if(py)py.textContent='';
        const ko=document.getElementById('priceKorean'); if(ko)ko.textContent='';
        setTimeout(() => {
          if (importedLegacyDesc) {
            const d = form.elements['description'];
            if (d && !d.value.trim()) d.value = importedLegacyDesc;
          }
        }, 0);
      }
      syncFormByCategory();
      updateListingNo();
    });
  }

  // category2 변경 핸들러
  const cat2El = document.getElementById('cat2Select');
  if (cat2El) {
    cat2El.addEventListener('change', () => {
      syncFormByCategory();
      updateListingNo();
    });
  }

  // 초기화
  syncCategory2();
  syncFormByCategory();


  const priceEl = form.elements['price'];
  if (priceEl) priceEl.addEventListener('input', () => { const el=document.getElementById('priceKorean'); if(el)el.textContent=toKoreanPrice(priceEl.value); });

  // ── 면적 양방향 자동 변환 (이벤트 위임 방식 — 중복 name 대응) ──
  const _areaPairs = [
    ['areaM2','areaPy'],
    ['exclusiveAreaM2','exclusiveAreaPy'],
    ['supplyAreaM2','supplyAreaPy'],
    ['landAreaM2','landAreaPy'],
    ['buildingAreaM2','buildingAreaPy'],
    ['totalFloorAreaM2','totalFloorAreaPy'],
  ];
  form.addEventListener('input', (e) => {
    const name = e.target.name;
    if (!name || e.target.disabled) return;
    for (const [m2n, pyn] of _areaPairs) {
      if (name === m2n && e.target.value) {
        const pyEl = form.querySelector(`[name="${pyn}"]:not([disabled])`);
        if (pyEl) pyEl.value = m2ToPy(e.target.value);
        break;
      }
      if (name === pyn && e.target.value) {
        const m2El = form.querySelector(`[name="${m2n}"]:not([disabled])`);
        if (m2El) m2El.value = pyToM2(e.target.value);
        break;
      }
    }
  });

  const editId = new URLSearchParams(window.location.search).get('edit');
  const prefillId = new URLSearchParams(window.location.search).get('prefill');

  if (editId || prefillId) {
    (async () => {
      try {
        const isAuthed = await waitForAdminAuth();
        if (!isAuthed) return;
        const targetId = editId || prefillId;
        const target = await getListingFromSupabase(targetId);
        if (!target) { alert('매물을 찾을 수 없습니다.'); return; }

        if (editId) {
          isEditMode = true;
          const titleEl = document.getElementById('formTitle');
          if (titleEl) titleEl.textContent = '매물 수정';
        } else if (prefillId) {
          const titleEl = document.getElementById('formTitle');
          if (titleEl) titleEl.textContent = '홈페이지 매물 등록';
        }

        Object.entries(target).forEach(([key, value]) => {
          if (key === 'imageUrls' || (prefillId && key === 'id') || key === 'stickers' ||
              key === 'promotionStickers' || key === 'promotion_stickers' ||
              key === 'badges' || key === 'tags' || key === 'labels' ||
              key === 'isRecommended' || key === 'is_recommended' ||
              key === 'isUrgent' || key === 'is_urgent') return;
          // querySelectorAll 로 같은 name 가진 여러 입력 모두 채움 (disabled 포함)
          const els = form.querySelectorAll(`[name="${key}"]`);
          if (!els.length) return;
          els.forEach(el => {
            if (el.type === 'checkbox') {
              el.checked = value === true || value === 'true';
            } else if (el.type !== 'hidden' || key === 'propertyType') {
              el.value = (value !== null && value !== undefined) ? value : '';
            }
          });
        });

        // stickers 체크박스 상태 초기화 및 설정
        if (form.elements['publicAddress']) form.elements['publicAddress'].value = getPublicAddress(target);
        if (form.elements['mapAddress']) form.elements['mapAddress'].value = getMapSearchAddress(target);
        if (form.elements['privateDetailAddress']) form.elements['privateDetailAddress'].value = getPrivateDetailAddress(target);

        form.querySelectorAll('input[name="stickers"]').forEach(el => el.checked = false);
        normalizePromotionStickers(target).forEach(sticker => {
          const chk = form.querySelector(`input[name="stickers"][value="${sticker}"]`);
          if (chk) chk.checked = true;
        });

        // 수정 모드: hidden id 필드에 Supabase 문서 ID를 명시적으로 설정
        // (hidden input 은 루프에서 propertyType 외에 값이 채워지지 않으므로 여기서 보완)
        if (editId) {
          const hiddenId = form.elements['id'];
          if (hiddenId) hiddenId.value = editId;
        }

        // Clear hidden id in prefill mode
        if (prefillId) {
          const hiddenId = form.elements['id'];
          if (hiddenId) hiddenId.value = '';
        }

        // category1 / category2 채우기 (신규 필드 우선, 없으면 레거시 propertyType 매핑)
        const _tc1 = target.category1 || PT_TO_CAT1[target.propertyType || ''] || '';
        const _tc2 = target.category2 || PT_TO_CAT2[target.propertyType || ''] || '';
        const _c1El = document.getElementById('cat1Select');
        if (_c1El && _tc1) {
          _c1El.value = _tc1;
          syncCategory2();
        }
        const _c2El = document.getElementById('cat2Select');
        if (_c2El && _tc2) _c2El.value = _tc2;
        syncFormByCategory();

        // hiddenPropertyType 복원
        const hiddenPt = form.elements['propertyType'];
        if (hiddenPt && target.propertyType) hiddenPt.value = target.propertyType;

        if (typeof window.refreshPricePreviews === 'function') window.refreshPricePreviews();
        window.dispatchEvent(new Event('hitop:price-values-updated'));

        // 수정 모드 로드 시 이미지 URL 진단 로그
        console.log('[LOAD LISTING FOR EDIT]', {
          id: target.id,
          title: target.title,
          imageUrls: target.imageUrls,
          imageUrl: target.imageUrl,
        });

        imageContainer.innerHTML = '';
        const urls = (target.imageUrls && target.imageUrls.length)
          ? target.imageUrls : (target.imageUrl ? [target.imageUrl] : []);
        urls.forEach((url) => addImageRow(url));
        if (!urls.length) addImageRow();
        
        if (editId) {
          const noDisp = document.getElementById('listingNoDisplay');
          if (noDisp) noDisp.textContent = target.listingNo || '-';
          const cancelBtn = document.getElementById('cancelEditBtn');
          if (cancelBtn) cancelBtn.classList.remove('hidden');
          // 수정모드에서만 삭제 버튼 표시
          const deleteBtn = document.getElementById('deleteListingBtn');
          if (deleteBtn) deleteBtn.classList.remove('hidden');
        }
        
        const pyEl = document.getElementById('areaPyeong');
        if (pyEl && target.area) pyEl.textContent = toPyeong(target.area);
        const koEl = document.getElementById('priceKorean');
        if (koEl && target.price) koEl.textContent = toKoreanPrice(target.price);
      } catch (err) {
        console.error('매물 조회 오류:', err);
        alert('매물을 불러오지 못했습니다.');
      }
    })();
  }

  document.getElementById('cancelEditBtn')?.addEventListener('click', () => { window.location.href='admin-listings.html'; });

  // ── 삭제 버튼 (수정모드에서만 표시) ──
  document.getElementById('deleteListingBtn')?.addEventListener('click', () => {
    if (!editId) return;
    if (!confirm('정말 이 매물을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.')) return;
    (async () => {
      try {
        const isAuthed = await waitForAdminAuth();
        if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
        await deleteListingFromSupabase(editId);
        alert('삭제되었습니다.');
        window.location.href = 'admin-listings.html';
      } catch (err) {
        console.error('매물 삭제 오류:', err);
        alert('매물 삭제 중 오류가 발생했습니다.');
      }
    })();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    // 업로드 진행 중이면 저장 차단
    if (imageContainer?.querySelector('.img-upload-status.uploading')) {
      alert('이미지 업로드가 진행 중입니다. 완료 후 저장해주세요.');
      return;
    }
    const fd = new FormData(form);
    const payload = {};
    for (const [key,value] of fd.entries()) { if(key!=='imageUrls') payload[key]=value; }
    // imageUrls: Supabase public URL만 저장 (Drive 링크·샘플 이미지 제외)
    payload.publicAddress = (payload.publicAddress || payload.displayAddress || '').trim();
    payload.mapAddress = (payload.mapAddress || payload.address || payload.privateAddress || payload.locationAddress || payload.roadAddress || payload.jibunAddress || payload.publicAddress || '').trim();
    payload.privateDetailAddress = (payload.privateDetailAddress || payload.detailAddress || '').trim();
    payload.displayAddress = payload.publicAddress;
    payload.address = payload.mapAddress;
    if (!payload.privateDetailAddress) delete payload.privateDetailAddress;

    payload.imageUrls = Array.from(form.querySelectorAll('input[name="imageUrls"]'))
      .map(el => el.value.trim())
      .filter(v => v && !isDriveUrl(v) && !v.startsWith('images/'));

    // category1/category2 저장 + propertyType 하위호환 도출
    const _sCat1 = form.elements['category1']?.value || '';
    const _sCat2 = form.elements['category2']?.value || '';
    if (_sCat1) {
      payload.category1 = _sCat1;
      if (_sCat2) payload.category2 = _sCat2;
      // 기존 propertyType 필드 하위호환 유지
      payload.propertyType = derivePropertyType(_sCat1, _sCat2);
    }

    // Price fields are stored as plain numeric strings. UI commas are display-only.
    ['price', 'salePrice', 'deposit', 'monthlyRent', 'presalePrice', 'managementFee', 'premium'].forEach(k => {
      if (payload[k] === '' || payload[k] === undefined) {
        delete payload[k];
        return;
      }
      const digits = String(payload[k]).replace(/[^\d]/g, '');
      if (digits) payload[k] = digits;
      else delete payload[k];
    });
    // Convert numeric area fields
    ['areaM2','areaPy','exclusiveAreaM2','exclusiveAreaPy','supplyAreaM2','supplyAreaPy',
     'landAreaM2','landAreaPy','buildingAreaM2','buildingAreaPy','totalFloorAreaM2','totalFloorAreaPy'
    ].forEach(k => { if (payload[k]) payload[k] = Number(payload[k]); else if (payload[k] === '') delete payload[k]; });
    // Auto‑calculate missing counterparts
    if (payload.areaM2 && !payload.areaPy) payload.areaPy = Number(m2ToPy(payload.areaM2));
    if (payload.areaPy && !payload.areaM2) payload.areaM2 = Number(pyToM2(payload.areaPy));
    if (payload.exclusiveAreaM2 && !payload.exclusiveAreaPy) payload.exclusiveAreaPy = Number(m2ToPy(payload.exclusiveAreaM2));
    if (payload.exclusiveAreaPy && !payload.exclusiveAreaM2) payload.exclusiveAreaM2 = Number(pyToM2(payload.exclusiveAreaPy));
    if (payload.supplyAreaM2 && !payload.supplyAreaPy) payload.supplyAreaPy = Number(m2ToPy(payload.supplyAreaM2));
    if (payload.supplyAreaPy && !payload.supplyAreaM2) payload.supplyAreaM2 = Number(pyToM2(payload.supplyAreaPy));
    if (payload.landAreaM2 && !payload.landAreaPy) payload.landAreaPy = Number(m2ToPy(payload.landAreaM2));
    if (payload.landAreaPy && !payload.landAreaM2) payload.landAreaM2 = Number(pyToM2(payload.landAreaPy));
    if (payload.buildingAreaM2 && !payload.buildingAreaPy) payload.buildingAreaPy = Number(m2ToPy(payload.buildingAreaM2));
    if (payload.buildingAreaPy && !payload.buildingAreaM2) payload.buildingAreaM2 = Number(pyToM2(payload.buildingAreaPy));
    if (payload.totalFloorAreaM2 && !payload.totalFloorAreaPy) payload.totalFloorAreaPy = Number(m2ToPy(payload.totalFloorAreaM2));
    if (payload.totalFloorAreaPy && !payload.totalFloorAreaM2) payload.totalFloorAreaM2 = Number(pyToM2(payload.totalFloorAreaPy));
    // 빈 텍스트 필드 정리
    ['floorInfo','zoning','parkingCount','approvalDate','detailDescription',
     'complexName','buildingDong','unitNumber','unitType'].forEach(k => { if (payload[k] === '' || payload[k] === undefined) delete payload[k]; });
    // Legacy area handling for compatibility
    if (payload.area) {
      payload.area = Number(payload.area);
    } else if (payload.areaM2) {
      payload.area = Number(payload.areaM2);
    }
    payload.stickers = normalizePromotionStickers({
      stickers: Array.from(form.querySelectorAll('input[name="stickers"]:checked')).map(el => el.value)
    });
    payload.pinSlot = Number(form.elements['pinSlot']?.value || 0);
    if (payload.pinSlot > 0 && !payload.stickers.includes('추천매물')) {
      payload.stickers = [...payload.stickers, '추천매물'];
    }
    delete payload.isRecommended;
    delete payload.is_recommended;
    delete payload.isUrgent;
    delete payload.is_urgent;
    delete payload.promotionStickers;
    delete payload.promotion_stickers;
    delete payload.badges;
    delete payload.tags;
    delete payload.labels;
    if (!payload.status) payload.status = '거래가능';

    const address = getMapSearchAddress(payload);

    // Drive 링크가 아직 남아 있는 행이 있으면 경고 (저장 차단은 아님)
    const driveRows = Array.from(form.querySelectorAll('input[name="imageUrls"]'))
      .filter(el => isDriveUrl(el.dataset.driveUrl));
    if (driveRows.length > 0) {
      alert(`사진 ${driveRows.length}장이 아직 Google Drive 링크입니다.\n📎 파일 선택 버튼으로 이미지를 다시 업로드해 주세요.\n(Drive 링크는 저장되지 않으며 목록에서 이미지가 표시되지 않습니다.)`);
      return;
    }

    // 저장 직전 payload 진단 로그
    console.log('[SAVE LISTING PAYLOAD]', {
      title: payload.title,
      category1: payload.category1,
      propertyType: payload.propertyType,
      imageUrls: payload.imageUrls,
    });

    const performSave = async (lat = null, lng = null) => {
      // geocoder 결과 우선 적용 (null이면 FormData 기존값 유지)
      if (lat !== null) payload.lat = Number(lat);
      if (lng !== null) payload.lng = Number(lng);

      // lat/lng 정리: 빈 값·NaN 제거, 문자열 숫자는 Number로 변환
      ['lat', 'lng'].forEach(k => {
        const v = payload[k];
        if (v === '' || v === null || v === undefined) { delete payload[k]; return; }
        const n = Number(v);
        if (isNaN(n)) delete payload[k];
        else payload[k] = n;
      });

      if (payload.id) {
        // 수정 — Supabase updateDoc
        const docId = payload.id;
        delete payload.id;
        delete payload.createdAt;
        delete payload.updatedAt;
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await updateListingInSupabase(docId, payload);
          window.location.href = 'admin-listings.html';
        } catch (err) {
          console.error('매물 수정 오류:', err);
          alert('매물 수정 중 오류가 발생했습니다.');
        }
      } else {
        // 신규 등록 — Supabase 저장
        if (!payload.listingNo) payload.listingNo = getNextPropertyNumber();
        if (!payload.property_number) payload.property_number = payload.listingNo;
        if (!payload.status) payload.status = '거래가능';
        delete payload.id;
        delete payload.createdAt;
        delete payload.updatedAt;
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await createListingInSupabase(payload);
          window.location.href = 'admin-listings.html';
        } catch (err) {
          console.error('매물 등록 오류:', err);
          console.error('저장 시도 데이터:', payload);
          alert(`매물 등록 중 오류가 발생했습니다.\n${err?.message || ''}`)
        }
      }
    };

    // 카카오 Geocoder를 활용하여 주소를 좌표(lat/lng)로 변환
    if (typeof kakao !== 'undefined' && kakao.maps && kakao.maps.services && address) {
      const geocoder = new kakao.maps.services.Geocoder();
      geocoder.addressSearch(address, (result, status) => {
        if (status === kakao.maps.services.Status.OK && result && result[0]) {
          const lat = result[0].y;
          const lng = result[0].x;
          console.log(`[주소 좌표 변환 성공] ${address} -> lat: ${lat}, lng: ${lng}`);
          performSave(lat, lng);
        } else {
          console.warn(`[주소 좌표 변환 실패] ${address}, status: ${status}. 좌표 없이 저장을 시도합니다.`);
          performSave(null, null);
        }
      });
    } else {
      console.warn('[카카오 지도 Geocoder 사용 불가] geocoder가 로드되지 않았거나 주소가 비어있습니다.');
      performSave(null, null);
    }
  });
};

// ─────────────────────────────────────────────
// admin-listings.html
// ─────────────────────────────────────────────
const setupAdminListingsMgmt = () => {
  if (!requireAdminLogin()) return;
  const listEl       = document.getElementById('adminListings');
  const paginationEl = document.getElementById('pagination');
  if (!listEl) return;
  const PAGE_SIZE=10; let currentPage=1, sortMode='date', filtered=[];
  let _allListings = [];

  const applyFilters = () => {
    const search   = (document.getElementById('searchInput')?.value||'').toLowerCase();
    const category = document.getElementById('filterCategory')?.value||'';
    const dealType = document.getElementById('filterDealType')?.value||'';
    const status   = document.getElementById('filterStatus')?.value||'';
    let listings = [..._allListings];
    if (search)   listings=listings.filter(i=>
      (i.title || '').toLowerCase().includes(search) ||
      getPublicAddress(i).toLowerCase().includes(search) ||
      getMapSearchAddress(i).toLowerCase().includes(search) ||
      getPrivateDetailAddress(i).toLowerCase().includes(search)
    );
    if (category) listings=listings.filter(i=>getCategory1(i)===category);
    if (dealType) listings=listings.filter(i=>i.dealType===dealType);
    if (status==='done')   listings=listings.filter(i=>i.status==='done');
    else if (status==='public') listings=listings.filter(i=>i.status!=='done');
    if (sortMode==='date')  listings.sort((a,b)=>(b.createdAt||b.id||'').localeCompare(a.createdAt||a.id||''));
    else listings.sort((a,b)=>Number(getMainPrice(b))-Number(getMainPrice(a)));
    filtered=listings; currentPage=1; renderPage();
  };

  const renderPage = () => {
    const total=filtered.length;
    const totalCountEl=document.getElementById('totalCount'); if(totalCountEl) totalCountEl.textContent=`총 ${total}개`;
    const start=(currentPage-1)*PAGE_SIZE;
    const pageItems=filtered.slice(start,start+PAGE_SIZE);
    listEl.innerHTML = pageItems.length
      ? pageItems.map(item => {
          const isDone=item.status==='done';
          const isRecItem=hasPromotionSticker(item,'추천매물');
          const pin=item.pinSlot||0;
          return `<article class="admin-item${isDone?' admin-item-done':''}">
            <div class="admin-item-header">
              ${item.listingNo?`<span class="admin-item-no">${item.listingNo}</span>`:''}
              <strong class="admin-item-title">${item.title}${isDone?' <span class="badge-done">거래완료</span>':''}${pin>0?` <span class="badge-pin">📌 상단${pin}</span>`:''}${isRecItem&&pin===0?' <span class="badge-rec">⭐ 추천</span>':''}</strong>
              <span class="admin-item-date">등록 ${(item.createdAt||'').slice(0,10)||'-'}</span>
            </div>
            <p style="margin:4px 0;font-size:13px;">${getPropertyTypeLabel(item)} / ${item.dealType} · ${getAdminAddressSummary(item)}</p>
            <p style="margin:4px 0;font-size:13px;">${formatPropertyPrice(item)} · ${getCategory1(item) === '상가사무실' ? `${item.exclusiveAreaM2 || ''}㎡ (${item.exclusiveAreaPy || ''}평) / ${item.supplyAreaM2 || ''}㎡ (${item.supplyAreaPy || ''}평)` : `${item.areaM2 || item.area || ''}㎡ (${item.areaPy || ''}평)`}</p>
            <div class="admin-item-actions">
              <a href="admin-register.html?edit=${item.id}" class="adm-btn adm-btn-edit" style="text-decoration:none;">✏️ 수정</a>
              <button class="adm-btn adm-btn-hp" data-action="prefill" data-id="${item.id}" type="button">🏠 홈페이지</button>
              <button class="adm-btn adm-btn-done${isDone?' done-active':''}" data-action="done" data-id="${item.id}" type="button">${isDone?'↩ 완료취소':'✅ 거래완료'}</button>
              <button class="adm-btn adm-btn-del" data-action="delete" data-id="${item.id}" type="button">🗑 삭제</button>
            </div>
            <div class="admin-item-actions" style="margin-top:4px;border-top:1px solid #f0f0f0;padding-top:6px;">
              <button class="adm-btn adm-btn-rec${isRecItem?' rec-active':''}" data-action="recommend" data-id="${item.id}" type="button">⭐ ${isRecItem?'추천중':'추천'}</button>
              <button class="adm-btn adm-btn-pin1${pin===1?' pin-active':''}" data-action="pin1" data-id="${item.id}" type="button">📌 상단1${pin===1?' ✓':''}</button>
              <button class="adm-btn adm-btn-pin2${pin===2?' pin-active':''}" data-action="pin2" data-id="${item.id}" type="button">📌 상단2${pin===2?' ✓':''}</button>
              <button class="adm-btn adm-btn-unpin" data-action="unpin" data-id="${item.id}" type="button">해제</button>
            </div>
          </article>`;
        }).join('')
      : '<p style="padding:24px;color:#6B7280;">조건에 맞는 매물이 없습니다.</p>';
    if (paginationEl) {
      const tp=Math.ceil(total/PAGE_SIZE);
      paginationEl.innerHTML = tp<=1 ? '' :
        Array.from({length:tp},(_,i)=>i+1)
          .map(p=>`<button class="btn ${p===currentPage?'btn-primary':'btn-outline'}" data-page="${p}" type="button">${p}</button>`)
          .join('');
    }
  };

  ['searchInput'].forEach(id=>document.getElementById(id)?.addEventListener('input',applyFilters));
  ['filterCategory','filterDealType','filterStatus'].forEach(id=>document.getElementById(id)?.addEventListener('change',applyFilters));
  document.getElementById('sortDate')?.addEventListener('click',()=>{sortMode='date';document.getElementById('sortDate')?.classList.add('active');document.getElementById('sortPrice')?.classList.remove('active');applyFilters();});
  document.getElementById('sortPrice')?.addEventListener('click',()=>{sortMode='price';document.getElementById('sortPrice')?.classList.add('active');document.getElementById('sortDate')?.classList.remove('active');applyFilters();});
  paginationEl?.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-page]'); if(!btn)return;
    currentPage=Number(btn.dataset.page); renderPage(); window.scrollTo({top:0,behavior:'smooth'});
  });
  const updatePinRecommend = async (id, pinSlot, makeRec) => {
    try {
      const isAuthed = await waitForAdminAuth();
      if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
      const item = _allListings.find(i => i.id === id);
      if (!item) return;
      let newStickers = [...(item.stickers || [])];
      if (makeRec && !newStickers.includes('추천매물')) newStickers.push('추천매물');
      else if (!makeRec) newStickers = newStickers.filter(s => s !== '추천매물');
      // 같은 슬롯을 가진 다른 매물 먼저 해제 (partial update)
      if (pinSlot > 0) {
        const toUnpin = _allListings.find(i => i.id !== id && (i.pinSlot || 0) === pinSlot);
        if (toUnpin) {
          await updateListingInSupabase(toUnpin.id, { pinSlot: 0 });
          _allListings = _allListings.map(i => i.id === toUnpin.id ? { ...i, pinSlot: 0 } : i);
        }
      }
      // partial update: stickers + pin_slot만 변경
      await updateListingInSupabase(id, { stickers: newStickers, pinSlot });
      _allListings = _allListings.map(i => i.id === id ? { ...i, pinSlot, stickers: newStickers } : i);
      applyFilters();
    } catch(err) {
      const msg = err?.message || err?.details || err?.hint || err?.code || String(err);
      console.error('핀/추천 처리 오류:', msg, err);
      alert('처리 중 오류: ' + msg);
    }
  };

  listEl.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-action]'); if(!btn)return;
    const {action,id}=btn.dataset;
    if (action==='recommend') {
      const item = _allListings.find(i => i.id === id);
      if (!item) return;
      const isCurrentlyRec = hasPromotionSticker(item, '추천매물');
      (async () => { await updatePinRecommend(id, item.pinSlot || 0, !isCurrentlyRec); })();
      return;
    }
    if (action==='pin1') { (async () => { await updatePinRecommend(id, 1, true); })(); return; }
    if (action==='pin2') { (async () => { await updatePinRecommend(id, 2, true); })(); return; }
    if (action==='unpin') { (async () => { await updatePinRecommend(id, 0, false); })(); return; }
    if (action==='delete') {
      if(!confirm('정말 이 매물을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.'))return;
      (async()=>{
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await deleteListingFromSupabase(id);
          _allListings=_allListings.filter(i=>i.id!==id);
          alert('삭제되었습니다.');
          applyFilters();
        } catch(err) {
          console.error('매물 삭제 오류:',err);
          alert('매물 삭제 중 오류가 발생했습니다.');
        }
      })();
    }
    if (action==='prefill') {
      window.location.href = `admin-register.html?prefill=${id}`;
      return;
    }
    if (action==='done') {
      const newStatus=(_allListings.find(i=>i.id===id)?.status==='done')?'':'done';
      const doneMsg = newStatus==='done' ? '이 매물을 거래완료로 변경하시겠습니까?' : '거래완료를 취소하시겠습니까?';
      if (!confirm(doneMsg)) return;
      (async()=>{
        try {
          const isAuthed = await waitForAdminAuth();
          if (!isAuthed) { alert('관리자 권한이 없습니다.'); return; }
          await updateListingInSupabase(id,{status:newStatus});
          _allListings=_allListings.map(i=>i.id===id?{...i,status:newStatus}:i);
          applyFilters();
        } catch(err) {
          console.error('거래완료 처리 오류:',err);
          alert('거래완료 처리 중 오류가 발생했습니다.');
        }
      })();
    }
  });

  (async () => {
    listEl.innerHTML = '<p style="padding:24px;color:#6B7280;">매물 목록을 불러오는 중...</p>';
    try {
      const isAuthed = await waitForAdminAuth();
      if (!isAuthed) {
        listEl.innerHTML = '<p style="padding:24px;color:#e53e3e;">관리자 인증이 완료되지 않았습니다.</p>';
        return;
      }
      _allListings = await readListingsFromSupabase({ publicOnly: true });
    } catch (err) {
      console.error('Supabase 매물 조회 오류:', err);
      listEl.innerHTML = '<p style="padding:24px;color:#e53e3e;">매물 정보를 불러오지 못했습니다.</p>';
      return;
    }
    applyFilters();
  })();
};

function setupPageBackButton() {
  const file = location.pathname.split('/').pop() || '';
  if (/^(admin|login|print-listing)/.test(file)) return;

  // 같은 사이트 내 이동 경로를 세션에 기록
  const KEY = 'hitop_nav_stack';
  const here = location.pathname + location.search;
  let stack = [];
  try {
    stack = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    if (!Array.isArray(stack)) stack = [];
  } catch (_) { stack = []; }
  if (stack[stack.length - 1] !== here) {
    stack.push(here);
    if (stack.length > 30) stack = stack.slice(-30);
    try { sessionStorage.setItem(KEY, JSON.stringify(stack)); } catch (_) {}
  }

  // 홈 화면에서는 이전 버튼 숨김
  const isHome = document.body.dataset.page === 'home' || location.pathname === '/' || file === 'index.html';
  if (isHome) return;

  const navWrap = document.querySelector('.site-header .nav-wrap');
  const brand = navWrap?.querySelector('.brand');
  if (!navWrap || !brand || navWrap.querySelector('.page-back-btn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'page-back-btn';
  btn.setAttribute('aria-label', '이전 페이지로 이동');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>이전</span>';

  btn.addEventListener('click', () => {
    let cur = [];
    try { cur = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (_) {}
    if (cur[cur.length - 1] === here) cur.pop();
    const prev = cur.length ? cur[cur.length - 1] : '';
    try { sessionStorage.setItem(KEY, JSON.stringify(cur)); } catch (_) {}

    let sameOriginRef = false;
    try {
      if (document.referrer) {
        const u = new URL(document.referrer);
        sameOriginRef = u.origin === location.origin && (u.pathname + u.search) !== here;
      }
    } catch (_) {}

    if (sameOriginRef && history.length > 1) {
      history.back();
    } else if (prev && prev !== here) {
      location.href = prev;
    } else if (history.length > 1) {
      history.back();
    } else {
      location.href = '/';
    }
  });

  const group = document.createElement('div');
  group.className = 'nav-brand-group';
  brand.parentNode.insertBefore(group, brand);
  group.appendChild(btn);
  group.appendChild(brand);
}

// ─────────────────────────────────────────────
// 진입점
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // 고객용 공개 화면에만 매물 안내 도우미를 불러온다.
  // 케이탑(?office=ktop)으로 연 계산기·서식모음에는 하이탑 상담 챗봇을 띄우지 않는다.
  if (!/^(admin|login|print-listing)/.test(location.pathname.split('/').pop()) && document.documentElement.dataset.office !== 'ktop') {
    const chatbotStyle = document.createElement('link');
    chatbotStyle.rel = 'stylesheet';
    chatbotStyle.href = '/assets/chatbot/chatbot-20261203-intake1.css';
    document.head.append(chatbotStyle);
    const chatbotScript = document.createElement('script');
    chatbotScript.src = '/assets/chatbot/chatbot-20261203-exclusive1.js';
    chatbotScript.defer = true;
    document.body.append(chatbotScript);

    // 떠 있는 "매물 상담" 버튼이 하단 회사정보를 가리지 않게, 하단바가 보이는 만큼 위로 올린다
    const footer = document.querySelector('.site-footer-v2');
    if (footer) {
      let queued = false;
      const lift = () => {
        queued = false;
        const visible = Math.min(footer.offsetHeight, Math.max(0, window.innerHeight - footer.getBoundingClientRect().top));
        document.documentElement.style.setProperty('--chat-lift', `${Math.round(visible)}px`);
      };
      const queue = () => { if (!queued) { queued = true; requestAnimationFrame(lift); } };
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', queue);
      if ('ResizeObserver' in window) new ResizeObserver(queue).observe(document.body);
      lift();
    }
  }
  if (isHitopPublicAnalyticsPage()) {
    readHitopAdAttribution();
    initHitopGoogleAdsTracking();
    loadHitopMetaPixel();
  }
  setupPageBackButton();
  setupMobileNav();
  setupHitopAnalyticsTracking();
  const page = document.body.dataset.page;
  if      (page === 'home')             setupHomePage();
  else if (page === 'listings')         setupListingsPage();
  else if (page === 'admin-dashboard')       setupAdminDashboard();
  else if (page === 'admin-register')        setupAdminRegister();
  else if (page === 'admin-listings')        setupAdminListingsMgmt();
  else if (page === 'admin-consults')        requireAdminLogin();
  else if (page === 'admin-consult-detail')  requireAdminLogin();
  else if (page === 'admin-info')            requireAdminLogin();
  else if (page === 'admin-parks')           requireAdminLogin();
  else if (page === 'admin-factories')       requireAdminLogin();
  else if (page === 'admin-warehouses')      requireAdminLogin();

  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('listingModal')?.addEventListener('click', e => { if(e.target===e.currentTarget) closeModal(); });
  document.getElementById('modalPrintBtn')?.addEventListener('click', e => {
    e.preventDefault();
    openListingPrintPage(e.currentTarget.dataset.id);
  });
  document.getElementById('lightboxClose')?.addEventListener('click', closeLightbox);
  document.getElementById('lightboxPrev')?.addEventListener('click', () => lightboxNav(-1));
  document.getElementById('lightboxNext')?.addEventListener('click', () => lightboxNav(1));
  document.getElementById('lightbox')?.addEventListener('click', e => { if(e.target===e.currentTarget) closeLightbox(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape')      { closeLightbox(); closeModal(); }
    if (e.key === 'ArrowLeft')   lightboxNav(-1);
    if (e.key === 'ArrowRight')  lightboxNav(1);
  });
});
