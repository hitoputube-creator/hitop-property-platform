/* 케이탑으로 열 때(?office=ktop)만 상호·연락처·링크를 케이탑부동산으로 바꾼다 (2026-12-24)
 * - 주소에 office=ktop 이 없으면 아무것도 하지 않는다. 하이탑 화면은 그대로다.
 * - 케이탑 정보가 바뀌면 아래 K 값만 고친다. (업무센터 office-profiles.js 의 ktop 값과 같게)
 * - 케이탑에 없는 정보(팩스·카카오·유튜브)는 하이탑 것이 보이지 않게 지운다.
 * - 하단 정보는 pajuktop.com 하단과 같다. */
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('office') !== 'ktop') return;
  var K = { name: '케이탑부동산', full: '케이탑부동산 공인중개사사무소', biz: '527-75-00406', mail: 'k-top2@naver.com', rep: '주세진', phone: '031-943-8000', addr: '경기 파주시 양지로 112, 초롱꽃마을 11단지 단지내상가 108호', reg: '41480-2024-00005', work: 'https://hitoputube-creator.github.io/hitop-ai-workcenter/ktop.html', home: 'https://pajuktop.com/', blog: 'https://blog.naver.com/k-top3' };
  var root = document.documentElement;
  root.dataset.office = 'ktop';
  var hide = document.createElement('style');
  hide.textContent = 'body{visibility:hidden}';
  document.head.appendChild(hide);
  setTimeout(function () { hide.remove(); }, 3000);
  var robots = document.createElement('meta');
  robots.name = 'robots'; robots.content = 'noindex';
  document.head.appendChild(robots);

  function swap(s) {
    return s
      .replace(/ · 팩스: ?[\d-]+/g, '').replace(/305-48-62183/g, K.biz).replace(/newpajucity@naver\.com/g, K.mail)
      .replace(/하이탑부동산공인중개사사무소/g, K.full)
      .replace(/하이탑부동산/g, K.name).replace(/하이탑/g, '케이탑').replace(/HITOP/g, 'KTOP')
      .replace(/031-949-8969/g, K.phone).replace(/주현희/g, K.rep)
      .replace(/경기도 파주시 책향기로 830, 1층/g, K.addr).replace(/41480-2016-00026/g, K.reg);
  }
  function link(h) {
    if (/^tel:/.test(h)) return 'tel:' + K.phone;
    if (/open\.kakao\.com|youtube\.com|admin\.html/.test(h)) return null;
    if (/blog\.naver\.com\/newpajucity/.test(h)) return K.blog;
    if (/write-consult\.html/.test(h)) return K.home + 'maemul.html';
    if (/hitoprealty\.com\/info/.test(h)) return K.home + 'unjeong-info.html';
    if (/hitoprealty\.com/.test(h)) return K.home;
    return h;
  }
  function text(node) {
    var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), t;
    while ((t = w.nextNode())) {
      if (/^(SCRIPT|STYLE)$/.test(t.parentNode.nodeName)) continue;
      var n = swap(t.nodeValue); if (n !== t.nodeValue) t.nodeValue = n;
    }
  }
  function apply() {
    document.title = swap(document.title);
    // 상단 메뉴: 하이탑 홈페이지 메뉴 대신 케이탑 메뉴
    document.querySelectorAll('.site-nav,.nav-menu,.hitop-main-nav').forEach(function (nav) {
      nav.innerHTML = '<a href="' + K.home + '">홈페이지</a><a href="' + K.home + 'unjeong-info.html">부동산정보</a><a href="' + K.blog + '" target="_blank" rel="noopener">블로그</a><a href="' + K.home + 'maemul.html">상담·매물접수</a><a class="nav-cta" href="' + K.work + '">업무센터</a>';
      nav.setAttribute('aria-label', '케이탑부동산 바로가기');
    });
    document.querySelectorAll('.hitop-header .hitop-subnav').forEach(function (nav) { nav.remove(); });
    document.querySelectorAll('header a.brand').forEach(function (a) {
      a.href = K.home;
      if (a.querySelector('img')) { a.textContent = K.name; a.style.cssText += ';font-weight:700;font-size:20px;color:inherit;text-decoration:none'; }
    });
    // 휴대폰에서는 메뉴가 접히므로 업무센터 버튼을 메뉴 밖에 따로 보인다
    document.querySelectorAll('.nav-toggle,.hitop-menu-toggle').forEach(function (t) {
      if (getComputedStyle(t).display === 'none') return;
      var a = document.createElement('a');
      a.href = K.work; a.textContent = '업무센터'; a.className = 'ktop-mobile-work';
      a.style.cssText = 'margin-left:auto;margin-right:8px;padding:7px 11px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;font-weight:600;color:#152960;text-decoration:none;white-space:nowrap';
      t.before(a);
    });
    // 하이탑 간판 사진(전화번호가 보임)이 깔린 상담 배너는 단색으로
    document.querySelectorAll('.calc-cta').forEach(function (e) { e.style.background = 'linear-gradient(100deg,#071747,#14347e)'; });
    document.querySelectorAll('.top-bar-hours').forEach(function (e) { e.textContent = '파주 운정신도시 ' + K.name; });
    document.querySelectorAll('.footer-v2-info span').forEach(function (e) { 
      var t = e.textContent.trim();
      if (/^팩스/.test(t)) e.remove();
      else if (/^이메일/.test(t)) e.insertAdjacentHTML('afterend', '<span>블로그: <a href="' + K.blog + '" target="_blank" rel="noopener" style="color:inherit">blog.naver.com/k-top3</a></span>');
    });
    document.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.href, n = link(h);
      if (n === null) a.remove(); else if (n !== h) a.href = n;
    });
    text(document.body);
    hide.remove();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true }); else apply();
})();
