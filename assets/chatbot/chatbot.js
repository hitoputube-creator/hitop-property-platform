/* Public listing guide. Never requests the private listings table or JSON data column. */
(() => {
  'use strict';
  const excluded = /^(admin|login)/.test(document.body.dataset.page || '') || /^(admin|print-listing)/.test(location.pathname.split('/').pop());
  if (excluded) return;

  const root = document.createElement('div');
  root.className = 'hitop-chat';
  root.innerHTML = `
    <button class="hc-launch" type="button" aria-label="하이탑 매물 상담 도우미 열기" aria-expanded="false" aria-controls="hc-panel">
      <img src="/assets/chatbot/hitop-helper-animated.gif?v=20261203-gif1" alt="" width="74" height="74"><span>매물 상담</span>
    </button>
    <section class="hc-panel" id="hc-panel" role="dialog" aria-modal="false" aria-label="하이탑 매물 상담 도우미" hidden>
      <header class="hc-header"><div><strong>Hi-Top</strong><span>하이탑부동산 상담 도우미</span></div><button class="hc-close" type="button" aria-label="닫기">×</button></header>
      <div class="hc-scene" aria-hidden="true"><img class="hc-scene-gif" src="/assets/chatbot/hitop-helper-animated.gif?v=20261203-gif1" alt="" width="146" height="163"></div>
      <div class="hc-feed" role="log" aria-live="polite"></div>
      <div class="hc-actions" aria-label="빠른 메뉴"></div>
      <form class="hc-input"><label class="hc-sr" for="hc-message">문의 내용</label><input id="hc-message" type="text" maxlength="120" placeholder="예: 운정역 근처 상가 월세" autocomplete="off"><button type="submit" aria-label="챗봇에 보내기">보내기</button></form>
      <p class="hc-note">매물 정보는 변동될 수 있어요. 정확한 조건은 상담으로 확인해 주세요.</p>
    </section>`;
  document.body.append(root);
  const launch = root.querySelector('.hc-launch');
  const panel = root.querySelector('.hc-panel');
  const feed = root.querySelector('.hc-feed');
  const actions = root.querySelector('.hc-actions');
  const input = root.querySelector('#hc-message');
  const link = (label, href) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    return a;
  };
  function say(message, visitor = false) {
    const bubble = document.createElement('div');
    bubble.className = `hc-bubble ${visitor ? 'hc-visitor' : 'hc-bot'}`;
    bubble.textContent = message;
    const scene = root.querySelector('.hc-scene');
    if (!visitor && !feed.children.length && scene) {
      const greeting = document.createElement('div');
      greeting.className = 'hc-greeting';
      greeting.append(bubble, scene);
      feed.append(greeting);
    } else {
      feed.append(bubble);
    }
    feed.scrollTop = feed.scrollHeight;
    return bubble;
  }
  function buttons(items) {
    actions.replaceChildren();
    items.forEach(([label, action]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', action);
      actions.append(button);
    });
    const greeting = feed.firstElementChild;
    if (feed.children.length === 1 && greeting?.classList.contains('hc-greeting')) {
      greeting.append(actions);
    } else {
      feed.append(actions);
    }
  }
  function contact(kind = 'buy', context = '') {
    const box = say('담당 공인중개사에게 바로 문의할 수 있어요. 아래 방법을 선택해 주세요.');
    const row = document.createElement('div');
    row.className = 'hc-links';
    const params = new URLSearchParams();
    if (kind === 'sell') params.set('type', 'sell');
    if (context && kind !== 'sell') params.set('listing', context);
    row.append(link('상담 내용 남기기', `/write-consult.html${params.size ? '?' + params : ''}`), link('전화 031-949-8969', 'tel:031-949-8969'), link('카카오 상담', 'https://open.kakao.com/o/snAYglwi'));
    box.append(row);
    buttons([['다른 매물 찾기', searchForm], ['처음으로', welcome]]);
  }
  function chatConsult(message, kind = 'buy') {
    if (feed.querySelector('.hc-consult-form button:disabled')) return;
    const phones = [...message.matchAll(/(?<!\d)01[016789][\s-]?\d{3,4}[\s-]?\d{4}(?!\d)/g)];
    const picked = phones.length === 1 ? phones[0][0] : '';
    feed.querySelector('.hc-consult-form')?.remove();
    const form = document.createElement('form');
    form.className = 'hc-search hc-consult-form';
    form.innerHTML = '<strong>상담 접수</strong><label>이름<input name="name" autocomplete="name" maxlength="60" required></label><label>연락처<input name="phone" type="tel" autocomplete="tel" maxlength="25" required></label><label>문의 내용<textarea name="message" rows="3" maxlength="500" required></textarea></label><label class="hc-consult-consent"><input name="privacy" type="checkbox" required><span>상담을 위해 이름·연락처·문의 내용을 수집하며, 문의 내용과 연락처가 하이탑 담당자의 텔레그램 상담접수 채팅으로 전달되는 데 동의합니다.</span></label><a href="/write-consult.html" target="_blank" rel="noopener noreferrer">개인정보 수집 안내</a><p role="status" class="hc-range-error" hidden></p><button type="submit">상담 접수하기</button>';
    form.elements.phone.value = picked;
    form.elements.message.value = message;
    const status = form.querySelector('[role="status"]');
    const button = form.querySelector('button');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (button.disabled || !form.reportValidity()) return;
      const name = form.elements.name.value.trim(), phone = form.elements.phone.value.replace(/[^\d]/g,''), message = form.elements.message.value.trim();
      status.hidden = false;
      if (!name || !message || !/^01[016789]\d{7,8}$/.test(phone)) { status.textContent = '이름, 휴대전화 번호와 문의 내용을 확인해 주세요.'; return; }
      button.disabled = true;
      status.textContent = '상담을 접수하고 있어요.';
      try {
        const {supabase} = await import('/supabase-config.js');
        const anon = supabase.supabaseKey;
        const endpoint = new URL('/rest/v1/consultations',supabase.supabaseUrl);
        const response = await fetch(endpoint, {method:'POST',headers:{apikey:anon,Authorization:'Bearer '+anon,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({inquiry_type:kind === 'sell' ? '매도·임대 의뢰' : '기타 문의',title:'채팅 상담',name,phone,message,source:'write-consult',status:'접수',agree_privacy:true})});
        if (!response.ok) throw new Error('Consultation not stored');
      } catch {
        status.textContent = '접수하지 못했어요. 다시 시도하거나 031-949-8969로 연락해 주세요.';
        button.disabled = false;
        return;
      }
      form.remove();
      say('상담이 접수됐어요. 담당자가 남겨주신 번호로 연락드릴게요.');
    });
    feed.append(form);
    form.elements.name.focus();
    feed.scrollTop = feed.scrollHeight;
  }
  const amount = (v, fromWon = false) => {
    const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n) || n <= 0) return '';
    const man = fromWon ? (n >= 10000 ? n / 10000 : n) : (n >= 100000000 ? n / 10000 : n);
    return man >= 10000 ? `${(man / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억` : `${man.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만원`;
  };
  function price(item) {
    const deal = String(item.deal_type || '');
    const rental = /월세|임대/.test(deal);
    const sale = amount(item.sale_price), deposit = amount(item.deposit, rental), rent = amount(item.monthly_rent, rental);
    if (rental && rent) return `보증금 ${deposit || '문의'} / 월세 ${rent}`;
    if (/전세/.test(deal) && deposit) return `전세 ${deposit}`;
    return sale ? `매매 ${sale}` : [deposit, rent].filter(Boolean).join(' / ') || '가격 문의';
  }
  const pyeongText = ({minPy, maxPy}) => minPy != null && maxPy != null ? `약 ${minPy} ~ ${maxPy}평` : minPy != null ? `${minPy}평 이상` : maxPy != null ? `${maxPy}평 이하` : '';
  const conditionText = query => ["운정신도시", query.category, query.deal, pyeongText(query)].filter(Boolean);
  const inSizeRange = (item, minPy, maxPy) => {
    if (minPy == null && maxPy == null) return true;
    const py = Number(item.area_py);
    const m2 = Number(item.area_m2);
    const size = Number.isFinite(py) && py > 0 ? py : Number.isFinite(m2) && m2 > 0 ? Math.round(m2 * 0.3025 * 100) / 100 : null;
    return size != null && (minPy == null || size >= minPy) && (maxPy == null || size <= maxPy);
  };
  const publicText = (...values) => values.map(v => String(v ?? '').trim()).find(Boolean) || '';
  const publicNumber = (...values) => values.map(v => Number(String(v ?? '').replace(/,/g,''))).find(v => Number.isFinite(v) && v > 0) || null;
  function publicCard(row) {
    const category = [row.category1, row.category2].filter(Boolean).join(' ');
    const strictExclusive = /상가|사무실|주거|아파트|오피스텔|빌라|주택/.test(category) && !/토지|공장|창고|건물|빌딩/.test(String(row.category1 || ''));
    const pair = (py, m2) => ({py: py || (m2 ? Math.round(m2 / 3.305785 * 100) / 100 : null), m2: m2 || (py ? Math.round(py * 3.305785 * 100) / 100 : null)});
    const exclusive = pair(publicNumber(row.listed_exclusiveareapy), publicNumber(row.listed_exclusiveaream2,row.listed_exclusivearea));
    let size = exclusive;
    let areaLabel = '전용';
    if (/토지/.test(category)) {
      size = pair(publicNumber(row.listed_landareapy), publicNumber(row.listed_landaream2,row.listed_landarea));
      areaLabel = '토지';
    } else if (!strictExclusive && !exclusive.py) {
      size = pair(publicNumber(row.listed_buildingareapy), publicNumber(row.listed_buildingaream2,row.listed_buildingarea));
      areaLabel = '건물';
    }
    if (!strictExclusive && !size.py) {
      size = pair(publicNumber(row.area_py,row.listed_areapy,row.listed_area_py), publicNumber(row.area_m2,row.listed_aream2,row.listed_area_m2,row.listed_area));
    }
    return {...row, display_address:publicText(row.listed_publicaddress,row.listed_public_address,row.display_address,row.listed_displayaddress,row.listed_display_address), deal_type:publicText(row.deal_type,row.listed_dealtype,row.listed_deal_type), sale_price:publicText(row.sale_price,row.listed_saleprice), deposit:publicText(row.deposit,row.listed_deposit), monthly_rent:publicText(row.monthly_rent,row.listed_monthlyrent), area_py:size.py, area_m2:size.m2, area_label:areaLabel};
  }
  // Search by the public neighborhood name. This is not a parcel-boundary check.
  const inUnjeong = item => {
    const address = String(item.display_address ?? '').normalize('NFKC').replace(/\s+/g,'');
    const title = String(item.title ?? '').normalize('NFKC').replace(/\s+/g,'');
    return /운정(?:신도시|[1-6]동|[1-3]지구)|(?:와동|동패|목동|다율|야당|교하|당하|문발|신촌|연다산|오도|서패)동/.test(address) || (!address && /운정(?:신도시|[1-3]지구)/.test(title));
  };
  const unavailable = item => /완료|거래중지|비공개|^(done|sold|closed)$/i.test(item.status || '') || item.listed_is_completed === 'true';
  async function findListings(query) {
    const { category, deal, minPy, maxPy } = query;
    const result = say('공개 매물을 확인하고 있어요.');
    try {
      const { supabase } = await import('../../supabase-config.js');
      const data = [];
      const batchSize = 300;
      for (let offset = 0; ; offset += batchSize) {
        const { data: rows, error } = await supabase.from('public_listings')
        .select('id,title,display_address,category1,category2,deal_type,sale_price,deposit,monthly_rent,area_py,area_m2,status,listed_publicaddress:data->>publicAddress,listed_public_address:data->>public_address,listed_displayaddress:data->>displayAddress,listed_display_address:data->>display_address,listed_dealtype:data->>dealType,listed_deal_type:data->>deal_type,listed_exclusiveareapy:data->>exclusiveAreaPy,listed_exclusiveaream2:data->>exclusiveAreaM2,listed_exclusivearea:data->>exclusiveArea,listed_areapy:data->>areaPy,listed_area_py:data->>area_py,listed_aream2:data->>areaM2,listed_area_m2:data->>area_m2,listed_area:data->>area,listed_buildingareapy:data->>buildingAreaPy,listed_buildingaream2:data->>buildingAreaM2,listed_buildingarea:data->>buildingArea,listed_landareapy:data->>landAreaPy,listed_landaream2:data->>landAreaM2,listed_landarea:data->>landArea,listed_supplyareapy:data->>supplyAreaPy,listed_supplyaream2:data->>supplyAreaM2,listed_supplyarea:data->>supplyArea,listed_contractarea:data->>contractArea,listed_saleprice:data->>salePrice,listed_deposit:data->>deposit,listed_monthlyrent:data->>monthlyRent,listed_is_completed:data->>is_completed')
        .order('created_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + batchSize - 1);
        if (error) throw error;
        data.push(...(rows || []));
        if (!rows || rows.length < batchSize) break;
      }
      const matches = (data || []).map(publicCard).filter(item => {
        const cat = item.category2 || item.category1 || item.title || '';
        return (!category || cat.includes(category)) && (!deal || item.deal_type.includes(deal)) && inUnjeong(item) && !unavailable(item) && inSizeRange(item, minPy, maxPy);
      });
      result.textContent = matches.length ? `운정신도시 공개 매물 ${matches.length}건을 찾았어요. 최근 등록 순으로 모두 보여드릴게요.` : '운정신도시 공개 매물 중 조건에 맞는 것이 없어요. 원하시는 조건을 남기시면 직접 찾아드릴게요.';
      matches.forEach(item => {
        const card = document.createElement('article');
        card.className = 'hc-card';
        const title = document.createElement('strong');
        title.textContent = item.title || '매물 상세보기';
        const details = document.createElement('span');
        const size = item.area_py ? `${Number(item.area_py).toLocaleString('ko-KR')}평` : item.area_m2 ? `${Number(item.area_m2).toLocaleString('ko-KR')}㎡` : '';
        details.textContent = [item.display_address, size ? `${item.area_label} ${size}` : `${item.area_label}면적 미확인`, price(item)].filter(Boolean).join(' · ');
        card.append(title, details, link('매물 자세히 보기', `/listing-detail.html?id=${encodeURIComponent(item.id)}`));
        feed.append(card);
      });
      buttons([['조건 다시 찾기', () => searchForm(query)], ['직접 상담받기', () => contact('buy', conditionText(query).join(' · '))], ['처음으로', welcome]]);
    } catch (error) {
      console.error('Public listing guide error', error);
      result.textContent = '매물 목록을 잠시 불러오지 못했어요. 매물보기나 상담의뢰를 이용해 주세요.';
      const row = document.createElement('div');
      row.className = 'hc-links';
      row.append(link('매물보기', '/listings.html'), link('상담의뢰', '/write-consult.html'));
      result.append(row);
      buttons([['다시 시도', () => searchForm(query)], ['처음으로', welcome]]);
    }
    feed.scrollTop = feed.scrollHeight;
  }
  function searchForm(previous = {}) {
    feed.querySelector('.hc-search')?.remove();
    say('운정신도시 공개 매물을 찾아드려요. 조건을 비워두면 전체 매물을 보여드려요.');
    const form = document.createElement('form');
    form.className = 'hc-search';
    form.innerHTML = `<label>매물 종류<select name="category"><option value="">전체</option><option>상가</option><option>사무실</option><option>공장</option><option>창고</option><option>토지</option><option>아파트</option><option>오피스텔</option></select></label><label>거래 방식<select name="deal"><option value="">전체</option><option>매매</option><option>전세</option><option>월세</option></select></label><fieldset class="hc-search-wide hc-range"><legend>희망 면적 <small>(전용면적 기준 · 선택)</small></legend><div class="hc-range-row"><span aria-hidden="true">약</span><input name="minPy" aria-label="최소 평수 (전용면적 기준)" type="number" min="0.01" step="any" inputmode="decimal" placeholder="20" aria-describedby="hc-range-error"><span aria-hidden="true">~</span><input name="maxPy" aria-label="최대 평수 (전용면적 기준)" type="number" min="0.01" step="any" inputmode="decimal" placeholder="30" aria-describedby="hc-range-error"><span aria-hidden="true">평</span></div><p class="hc-range-error" id="hc-range-error" role="alert" hidden></p></fieldset><button type="submit">공개 매물 찾기</button>`;
    for (const name of ['category', 'deal', 'minPy', 'maxPy']) form.elements.namedItem(name).value = previous[name] ?? '';
    const minField = form.elements.namedItem('minPy');
    const maxField = form.elements.namedItem('maxPy');
    const rangeError = form.querySelector('.hc-range-error');
    form.addEventListener('input', () => { rangeError.hidden = true; rangeError.textContent = ''; maxField.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const values = new FormData(form);
      const minPy = minField.value === '' ? null : minField.valueAsNumber;
      const maxPy = maxField.value === '' ? null : maxField.valueAsNumber;
      if (minPy != null && maxPy != null && minPy > maxPy) {
        rangeError.hidden = false;
        rangeError.textContent = '최대 평수를 최소 평수 이상으로 입력해 주세요.';
        maxField.setAttribute('aria-invalid', 'true');
        maxField.focus();
        return;
      }
      const query = { category: values.get('category'), deal: values.get('deal'), minPy, maxPy };
      form.remove();
      say(conditionText(query).join(' · ') || '전체 매물', true);
      findListings(query);
    });
    feed.append(form);
    feed.scrollTop = feed.scrollHeight;
    buttons([['처음으로', welcome]]);
  }
  function welcome() {
    say('안녕하세요!\n무엇을 도와드릴까요?');
    buttons([['매물 찾기', searchForm], ['매도·임대 의뢰', () => chatConsult('', 'sell')], ['상담 남기기', () => chatConsult('')], ['오시는 길', () => {
      say('경기도 파주시 책향기로 830, 1층입니다. 평일 10:00~19:00에 전화 상담이 가능해요. 방문 전 연락해 주세요.');
      buttons([['전화하기', () => { location.href = 'tel:031-949-8969'; }], ['처음으로', welcome]]);
    }]]);
  }
  function open() {
    panel.hidden = false;
    launch.setAttribute('aria-expanded', 'true');
    if (!feed.children.length) welcome();
    input.focus();
  }
  function close() {
    panel.hidden = true;
    launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  }
  launch.addEventListener('click', () => panel.hidden ? open() : close());
  root.querySelector('.hc-close').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
  root.querySelector('.hc-input').addEventListener('submit', e => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    input.value = '';
    const sell = /매도|팔고|임대.?놓|내놓/.test(message);
    if (sell || /전화|연락|상담|문의|01[016789][\s-]?\d{3,4}[\s-]?\d{4}/.test(message)) return chatConsult(message, sell ? 'sell' : 'buy');
    if (/^(?:파주시?\s*)?운정(?:\s*신도시)?\s*(?:전체\s*)?(?:공개\s*)?(?:매물)?[!?.]*$/.test(message)) {
      say(message, true);
      return findListings({});
    }
    say(message, true);
    if (/위치|주소|영업시간|오시는/.test(message)) {
      say('경기도 파주시 책향기로 830, 1층 · 평일 10:00~19:00 · 전화 031-949-8969');
      return buttons([['전화하기', () => { location.href = 'tel:031-949-8969'; }], ['처음으로', welcome]]);
    }
    say('말씀하신 조건을 정확히 찾으려면 아래에서 종류와 지역을 선택해 주세요. 개별 조건 상담도 가능합니다.');
    buttons([['조건으로 매물 찾기', searchForm], ['담당자에게 문의', () => chatConsult(message)]]);
  });
})();
