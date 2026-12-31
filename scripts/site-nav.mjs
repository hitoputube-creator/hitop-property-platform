// Public site navigation. Generated pages import these helpers to keep the same links.
const mainLinks = [
  ['/listings.html', '매물보기', 'listings'],
  ['/industrial-parks.html', '산업단지', 'parks'],
  ['/factory-map.html', '공장·창고 지도', 'factory'],
  ['/library.html', '계약·자료실', 'library'],
  ['/#about', '하이탑소개', 'about'],
  ['/write-consult.html?type=sell', '상담의뢰', 'consult'],
];
const resources = [
  ['/guides.html', '계약 가이드', 'guides'],
  ['/forms.html', '서식모음', 'forms'],
  ['/calculator.html', '계산기', 'calculator'],
  ['/info.html', '부동산 소식', 'info'],
  ['/maps.html', '파주 지도', 'maps'],
];
const groups = {
  map: [mainLinks[1], mainLinks[2], resources[4]],
  resources: resources.slice(0, 4),
  listings: [
    ['/listings.html', '전체', 'all'],
    ['/factory-warehouse.html', '공장·창고', 'warehouse'],
    ['/commercial-office.html', '상가·사무실', 'commercial'],
    ['/land.html', '토지', 'land'],
    ['/residential.html', '아파트·오피스텔', 'residential'],
    ['/building.html', '건물·빌딩', 'building'],
  ],
};
const groupLabels = {map:'지도 바로가기', resources:'자료 바로가기', listings:'매물 종류'};
const current = (active, key) => active === key ? ' aria-current="page"' : '';
const link = ([href, name, key], active, cls = '') =>
  `<a href="${href}"${cls ? ' class="' + cls + '"' : ''}${current(active, key)}>${name}</a>`;
export const navAssets = '<link rel="stylesheet" href="/site-nav.css?v=20261231-1" />\n<script defer src="/site-nav.js?v=20261231-1"></script>';
export function primaryNav(active = '', resourceActive = '') {
  return `<button class="hitop-menu-toggle" type="button" aria-controls="hitop-main-nav" aria-expanded="false"><span aria-hidden="true">☰</span> 메뉴</button>
        <nav id="hitop-main-nav" class="hitop-main-nav" aria-label="메인 메뉴">
          ${mainLinks.slice(0,4).map(v => link(v, active)).join('\n          ')}
          <div class="hitop-mobile-resources" aria-label="계약·자료실 바로가기">
            ${resources.map(v => link(v, resourceActive)).join('\n            ')}
          </div>
          ${link(mainLinks[4], active)}
          ${link(mainLinks[5], active, 'hitop-consult-link')}
        </nav>`;
}
export function subNav(group, active = '') {
  if (!groups[group]) return '';
  return `<nav class="hitop-subnav" aria-label="${groupLabels[group]}">
          ${groups[group].map(v => link(v, active)).join('\n          ')}
        </nav>`;
}
