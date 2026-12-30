// 파주시 제조업공장등록현황 CSV(공공데이터포털)를 읽어 산업단지 밖 공장만 골라내는 도구.
// 관리자 페이지(admin-factories.html)에서 소장님이 올린 파일을 브라우저 안에서만 처리한다. 자료 자체는 여기 없다.
(function (root) {
  const LOT_FILES = ['book-city', 'chukhyeon2', 'dangdong', 'jeokseong', 'keumpa', 'lcd', 'moonbal1', 'moonbal2', 'osan', 'seonyu', 'studio-city', 'tanhyeon-national', 'tanhyeon', 'wollong'];
  const GROUPS = [['인쇄·제책', /인쇄(?!잉크)(?!용)|제책|제판|신문 발행/], ['종이', /종이|골판지|판지|원지/], ['화장품', /화장품/], ['화학', /화학|접착제|잉크|염료|세제|합성수지|도료|의약|가스 제조|수소|살균|광택제|연료/], ['식품', /식품|육류|곡물|장류|식료|과자|커피|빵|수산|떡|음료|김치|면류|조미|도시락|차류|두부|빙과|사료/], ['섬유·의류', /직물|섬유|의복|봉제|침구|편조|가죽|가방|신발|염색|자수|커튼/], ['플라스틱·고무', /플라스틱|고무|폴리스티렌/], ['가구·목재', /가구|목재|제재업|합판|나무/], ['금속', /금속|주물|주조|압연|금형|철물|도장|피막|스프링|철강|제련|야금|볼트|절삭|강관|탱크/], ['기계·장비', /기계|펌프|여과기|승강기|송풍기|열교환기|밸브|로봇|장비 제조|공기 조화|분사기|공구|자동차|운반/], ['전자·전기', /반도체|디스플레이|전자|음향|통신|주변기기|컴퓨터|조명|전기|액정|표시장치|배전|전선|축전지|측정|광학|의료/], ['비금속·건자재', /콘크리트|유리|시멘트|석재|요업|도자기|벽돌|레미콘|아스콘|플라스터/]];
  const kindOf = (v) => { v = (v || '').replace(/ 외 \d+ 종/, ''); const g = GROUPS.find(([, r]) => r.test(v)); return g ? g[0] : '기타'; };
  const sizeOf = (n) => n == null ? '미기재' : n < 5 ? '1~4명' : n < 10 ? '5~9명' : n < 30 ? '10~29명' : n < 100 ? '30~99명' : '100명 이상';
  const SIZES = ['1~4명', '5~9명', '10~29명', '30~99명', '100명 이상', '미기재'];

  // 따옴표 안 쉼표·줄바꿈까지 처리하는 CSV 읽기
  function parseCsv(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.replace(/^\uFEFF/, '').trim());
    return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }
  function decode(buf) {
    const u8 = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\uFEFF/, ''); }
    catch { return new TextDecoder('euc-kr').decode(u8); }
  }
  const jkey = (a) => { const m = (a || '').match(/파주시\s+(?:\S+[읍면]\s+)?(\S+[동리가])\s+(산\s?)?(\d+)(?:-(\d+))?/); if (!m) return null; const bon = (m[2] ? '산' : '') + m[3]; return { dong: m[1], bon, key: m[1] + ' ' + bon + (m[4] ? '-' + m[4] : '') }; };
  function place(r) {
    for (const k of ['지번주소', '도로명주소']) { const m = (r[k] || '').match(/파주시\s+([가-힣0-9]+[읍면])\s*([가-힣0-9]+리)?/); if (m) return [m[1], m[2] || '']; }
    for (const k of ['지번주소', '도로명주소']) { const m = (r[k] || '').match(/파주시\s+([가-힣0-9]+동)(?:\s|$)/) || (r[k] || '').match(/\(([가-힣0-9]+동)[,)]/); if (m) return [m[1], '']; }
    return ['확인 필요', ''];
  }
  const ll = (r) => { const a = parseFloat(r['위도']), b = parseFloat(r['경도']); return a > 37.6 && a < 38.1 && b > 126.6 && b < 127.1 ? [a, b] : null; };
  const dist = (p, q) => Math.hypot((p[1] - q[1]) * 111000 * Math.cos(37.8 * Math.PI / 180), (p[0] - q[0]) * 111000);
  const phone = (x) => (/^0\d{1,2}-0000-0000$/.test(x || '') ? '' : (x || ''));

  async function loadLots(base = '/scripts/lots/') {
    const lots = {};
    await Promise.all(LOT_FILES.map((f) => fetch(base + f + '.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) d.lots.forEach((l) => { lots[l[0].replace('산 ', '산')] = d.title; }); }).catch(() => {})));
    return lots;
  }

  // rows: CSV 행들, lots: {"문발동 499-1": "출판문화정보 국가산업단지", ...}
  function classify(rows, lots) {
    const base = {};
    Object.entries(lots).forEach(([k, t]) => { const m = k.match(/(\S+)\s+(산?\d+)/); if (m) (base[m[1] + '|' + m[2]] = base[m[1] + '|' + m[2]] || new Set()).add(t); });
    rows.forEach((r) => {
      const j = jkey(r['지번주소']);
      if ((r['산업단지명'] || '').trim()) { r._s = '단지명'; r._park = r['산업단지명'].trim(); }
      else if (j && lots[j.key]) { r._s = '필지'; r._park = lots[j.key]; }
      else { r._s = ''; r._park = ''; }
    });
    const cen = {};
    rows.forEach((r) => { const p = ll(r); if (r._s && p) (cen[r._park] = cen[r._park] || []).push(p); });
    const C = {}, R = {};
    Object.entries(cen).forEach(([k, v]) => {
      C[k] = [v.reduce((s, p) => s + p[0], 0) / v.length, v.reduce((s, p) => s + p[1], 0) / v.length];
      const ds = v.map((p) => dist(p, C[k])).sort((a, b) => a - b);
      R[k] = Math.max(300, ds[ds.length > 1 ? Math.floor(ds.length * 0.9) - 1 : 0] + 100);
    });
    const date = (rows.find((r) => r['데이터기준일자']) || {})['데이터기준일자'] || '';
    const out = [];
    rows.forEach((r) => {
      if (r._s) return;
      const j = jkey(r['지번주소']), notes = [];
      if (j && base[j.dong + '|' + j.bon]) notes.push('단지 필지와 본번이 같음(' + [...base[j.dong + '|' + j.bon]].sort().join('/') + ')');
      const p = ll(r);
      if (p) { let best = null; Object.keys(C).forEach((n) => { const d = dist(p, C[n]); if (d < R[n] && (!best || d < best[0])) best = [d, n]; }); if (best) notes.push('단지 가까이(' + best[1] + ', 약 ' + Math.floor(best[0] / 10) * 10 + 'm)'); }
      if (/산업단지|산단|출판도시/.test((r['도로명주소'] || '') + (r['지번주소'] || '') + (r['회사명'] || ''))) notes.push('주소·이름에 산업단지 표기');
      const [region, ri] = place(r), e = (r['종업원수'] || '').replace(/\D/g, ''), emp = e ? parseInt(e, 10) : null;
      out.push({ data_date: r['데이터기준일자'] || date, region, ri, name: r['회사명'], ceo: r['대표자명'], phone: phone(r['전화번호']), fax: phone(r['팩스번호']), kind: kindOf(r['업종명']), industry: r['업종명'], industry_code: r['업종번호'], product: r['생산품명'], material: r['주원자재명'], employees: emp, size: sizeOf(emp), road_address: r['도로명주소'], jibun_address: r['지번주소'], lat: p ? p[0] : null, lng: p ? p[1] : null, kic: r['지식산업센터명'], check_note: notes.join('; ') });
    });
    const order = { 읍: 0, 면: 1, 동: 2 };
    out.sort((a, b) => (order[a.region.slice(-1)] ?? 3) - (order[b.region.slice(-1)] ?? 3) || a.region.localeCompare(b.region, 'ko') || a.ri.localeCompare(b.ri, 'ko') || a.name.localeCompare(b.name, 'ko'));
    return { date, total: rows.length, inside: rows.length - out.length, items: out };
  }
  // 김포시 공장등록현황: 산업단지명·지번·대표자·좌표가 없다. 도로명으로 단지 안팎을 가른다.
  // 단지 안 공장도 park 이름을 붙여 돌려준다(화면에서는 빼고, 나중에 규칙을 고칠 때 다시 쓴다).
  const GIMPO_NAMED = /(양촌|학운\d?(?:-1)?|대포|율생|상마|통진|항공)(?:일반|지방)?산업단지/;
  function gimpoPark(a) {
    const m = a.match(GIMPO_NAMED), bon = Number((a.match(/학운리 (\d+)/) || [])[1]);
    if (m) return m[1];
    if (/대포산단\d*로/.test(a)) return '대포';
    if (/학운공단로/.test(a)) return '학운';
    if (/대명항로403번길/.test(a)) return '율생';
    if (/천호로 210(\D|$)/.test(a)) return '항공';
    if (/산단\d*로|황금\d*로/.test(a) || bon >= 1559) return '양촌·학운 일대'; // 학운리 1559번지부터는 단지를 만들며 새로 매긴 지번
    return /고양리 9(49|[5-7]\d)/.test(a) ? '상마' : null;
  }
  const gimpoCheck = (a, name) => !a ? '주소 없음' : /^(서울|인천)/.test(a) ? '주소가 김포가 아님' : /삼도공단로|양촌읍 삼도로|고양로117번길|천호로/.test(a) ? '산업단지와 이어진 도로' : /학운리|대포리|고양리|율생리|대벽리|옹정리/.test(a) ? '산업단지와 같은 리' : /산업단지|산단/.test(a + name) ? '주소·이름에 산업단지 표기' : '';
  const gimpoRegion = (a) => { if (/^(서울|인천)/.test(a)) return '확인 필요'; const m = a.match(/김포시 ([가-힣]+[읍면])(?:\s|$)/) || a.match(/\(([가-힣]+[읍면])[,)]/) || a.match(/\(([가-힣]+\d*동)[,)]/) || a.match(/김포시 ([가-힣]+\d*동)(?:\s|$)/); return m ? m[1].replace('양촌면', '양촌읍') : ''; };
  const roadOf = (a) => (a.match(/(?:^|\s)([가-힣]+\d*로(?:\d+번길|[가-힣]길)?|[가-힣]+\d*길)(?=[\s,])/) || [])[1] || '';
  const uniq = (v) => [...new Set(String(v || '').split(/,\s*/).map((x) => x.trim()).filter((x) => x && x !== '.'))].join(', ');
  function classifyGimpo(rows) {
    const items = [], inPark = [], roads = {}, date = (rows.find((r) => r['데이터기준일자']) || {})['데이터기준일자'] || '';
    const L = rows.filter((r) => r['회사명']).map((r) => { const a = (r['공장대표주소(도로명)'] || '').replace(/\s+/g, ' ').trim(); return { r, a, g: gimpoRegion(a), k: roadOf(a) }; });
    L.forEach((x) => { if (x.k && x.g && x.g !== '확인 필요') { const c = roads[x.k] = roads[x.k] || {}; c[x.g] = (c[x.g] || 0) + 1; } });
    // 읍면동이 안 적힌 주소는 같은 도로의 다른 공장(90% 이상 한 곳)을 보고 채운다
    const guess = (k) => { const c = Object.entries(roads[k] || {}).sort((p, q) => q[1] - p[1]), t = c.reduce((s, v) => s + v[1], 0); return c.length && c[0][1] >= 3 && c[0][1] >= t * 0.9 ? c[0][0] : ''; };
    L.forEach(({ r, a, g, k }) => {
      const e = (r['종업원수'] || '').replace(/\D/g, ''), emp = Number(e) || null, park = gimpoPark(a), jibun = /김포시 (?:\S+[읍면] )?\S+[리동] (?:산\s?)?\d/.test(a);
      const x = { data_date: r['데이터기준일자'] || date, region: g || guess(k) || '확인 필요', ri: (a.match(/김포시 [가-힣]+[읍면] ([가-힣0-9]+리)/) || [])[1] || '', name: r['회사명'], ceo: '', phone: phone(r['전화번호']), fax: phone(r['팩스번호']), kind: kindOf(r['업종명']), industry: r['업종명'], industry_code: (r['업종번호'] || '').replace(/[,\s]+$/, ''), product: uniq(r['생산품']), material: uniq(r['주원자재']), employees: emp, size: sizeOf(emp), road_address: jibun ? '' : a, jibun_address: jibun ? a : '', lat: null, lng: null, kic: (a.match(/([가-힣A-Za-z0-9]+ ?지식산업센터)/) || [])[1] || '', check_note: park ? '' : gimpoCheck(a, r['회사명']), park };
      (park ? inPark : items).push(x);
    });
    const order = { 읍: 0, 면: 1, 동: 2 };
    items.sort((p, q) => (order[p.region.slice(-1)] ?? 3) - (order[q.region.slice(-1)] ?? 3) || p.region.localeCompare(q.region, 'ko') || p.name.localeCompare(q.name, 'ko'));
    return { date, total: items.length + inPark.length, inside: inPark.length, items, inPark };
  }
  const cityOf = (rows) => { const r = rows[0] || {}; return !('회사명' in r) ? '' : '산업단지명' in r && rows.slice(0, 50).some((x) => /파주시/.test((x['지번주소'] || '') + (x['도로명주소'] || ''))) ? '파주' : '공장대표주소(도로명)' in r && rows.slice(0, 50).some((x) => /김포시/.test(x['공장대표주소(도로명)'])) ? '김포' : ''; };
  const api = { classifyGimpo, cityOf, parseCsv, decode, loadLots, classify, kindOf, SIZES, KINDS: GROUPS.map((g) => g[0]).concat('기타') };
  if (typeof module !== 'undefined') module.exports = api; else root.FactoryClassify = api;
})(typeof window !== 'undefined' ? window : globalThis);
