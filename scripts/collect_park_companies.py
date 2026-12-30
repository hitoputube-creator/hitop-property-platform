import csv,io,json,re,pathlib,urllib.request,urllib.parse,html
BASE='https://www.data.go.kr'
PAGE='https://data.edmgr.kr/dataView.do?id=www-data-go-kr-data-filedata-15127647'
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=45) as r:
        return r.read(12000000)
page=get(PAGE).decode('utf-8')
links=re.findall(r'https?://www\.data\.go\.kr/cmm/cmm/fileDownload\.do\?[^"\'<>\s]+',page)
if not links: raise SystemExit('No official file link discovered')
raw=get(html.unescape(links[0]))
for enc in ['utf-8-sig','cp949']:
    try: txt=raw.decode(enc);break
    except UnicodeDecodeError: continue
else: raise SystemExit('Unknown CSV encoding')
reader=csv.DictReader(io.StringIO(txt))
required={'회사명','산업단지명','업종명','데이터기준일자'}
if not required.issubset(set(reader.fieldnames or [])): raise SystemExit('Unexpected CSV schema; retain previous data')
items=[];dates=[];source_total=0;all_rows=[]
for row in reader:
    source_total+=1
    date=(row.get('데이터기준일자') or '').strip()
    if date:dates.append(date)
    all_rows.append(row)
    if not (row.get('산업단지명') or '').strip():continue
    items.append(dict(park=row['산업단지명'],name=row['회사명'],industry=row['업종명'],address=row.get('도로명주소') or row.get('지번주소','')))
if len(items)<100 or not dates: raise SystemExit('Incomplete dataset; retain previous data')
date=max(dates)
# 읍면동별 등록공장 집계 (회사명·지번 없이 숫자만 저장)
from collections import Counter,defaultdict
GROUPS=[('인쇄·제책',r'인쇄(?!잉크)(?!용)|제책|제판|신문 발행'),('종이',r'종이|골판지|판지|원지'),('화장품',r'화장품'),('화학',r'화학|접착제|잉크|염료|세제|합성수지|도료|의약|가스 제조|수소|살균|광택제|연료'),('식품',r'식품|육류|곡물|장류|식료|과자|커피|빵|수산|떡|음료|김치|면류|조미|도시락|차류|두부|빙과|사료'),('섬유·의류',r'직물|섬유|의복|봉제|침구|편조|가죽|가방|신발|염색|자수|커튼'),('플라스틱·고무',r'플라스틱|고무|폴리스티렌'),('가구·목재',r'가구|목재|제재업|합판|나무'),('금속',r'금속|주물|주조|압연|금형|철물|도장|피막|스프링|철강|제련|야금|볼트|절삭|강관|탱크'),('기계·장비',r'기계|펌프|여과기|승강기|송풍기|열교환기|밸브|로봇|장비 제조|공기 조화|분사기|공구|자동차|운반'),('전자·전기',r'반도체|디스플레이|전자|음향|통신|주변기기|컴퓨터|조명|전기|액정|표시장치|배전|전선|축전지|측정|광학|의료'),('비금속·건자재',r'콘크리트|유리|시멘트|석재|요업|도자기|벽돌|레미콘|아스콘|플라스터')]
def group(v):
    v=re.sub(r' 외 \d+ 종','',v or '')
    return next((g for g,r in GROUPS if re.search(r,v)),'기타')
def place(row):
    for key in ('지번주소','도로명주소'):
        m=re.search(r'파주시\s+([가-힣0-9]+[읍면])\s*([가-힣0-9]+리)?',row.get(key) or '')
        if m:return m.group(1),m.group(2) or ''
    for key in ('지번주소','도로명주소'):
        m=re.search(r'파주시\s+([가-힣0-9]+동)(?:\s|$)',row.get(key) or '') or re.search(r'\(([가-힣0-9]+동)[,)]',row.get(key) or '')
        if m:return m.group(1),''
    return '확인 필요',''
KINDS=[g for g,_ in GROUPS]+['기타']
cells=defaultdict(Counter);park_geo=defaultdict(lambda:[0,0.0,0.0])
regions=defaultdict(lambda:dict(total=0,inPark=0,kinds=Counter(),ri=Counter()))
for row in all_rows:
    a,b=place(row);r=regions[a];r['total']+=1
    try:
        la,lo=float(row['위도']),float(row['경도']);ok=37.6<la<38.1 and 126.6<lo<127.1
    except Exception: ok=False
    if ok and (row.get('산업단지명') or '').strip():
        c=park_geo[row['산업단지명']];c[0]+=1;c[1]+=la;c[2]+=lo
    elif ok: cells[(a,int(la/0.004),int(lo/0.005))][group(row.get('업종명'))]+=1
    if (row.get('산업단지명') or '').strip(): r['inPark']+=1;continue
    r['kinds'][group(row.get('업종명'))]+=1
    if b:r['ri'][b]+=1
    r['named']=r.get('named',0)+(1 if re.search('출판|산단|산업단지',(row.get('도로명주소') or '')+(row.get('지번주소') or '')) else 0)
    e=re.sub(r'[^0-9]','',row.get('종업원수') or '')
    r.setdefault('size',Counter())['미기재' if not e else '1~4명' if int(e)<5 else '5~9명' if int(e)<10 else '10~29명' if int(e)<30 else '30~99명' if int(e)<100 else '100명 이상']+=1
    r.setdefault('riKinds',defaultdict(Counter))[b or a][group(row.get('업종명'))]+=1
    r.setdefault('industry',Counter())[re.sub(r' 외 \d+ 종','',row.get('업종명') or '')]+=1
    try:
        la,lo=float(row['위도']),float(row['경도'])
        if 37.6<la<38.1 and 126.6<lo<127.1:
            c=r.setdefault('geo',defaultdict(lambda:[0,0.0,0.0]))[b or a];c[0]+=1;c[1]+=la;c[2]+=lo
    except Exception: pass
out={k:dict(total=v['total'],inPark=v['inPark'],outside=v['total']-v['inPark'],kinds=dict(v['kinds'].most_common()),ri=dict(v['ri'].most_common()),size=dict(v.get('size',{})),named=v.get('named',0),riKinds={x:dict(y.most_common(5)) for x,y in v.get('riKinds',{}).items()},industry=dict(Counter(v.get('industry',{})).most_common(12)),geo={x:[g[0],round(g[1]/g[0],4),round(g[2]/g[0],4)] for x,g in v.get('geo',{}).items()}) for k,v in sorted(regions.items(),key=lambda x:-x[1]['total'])}
extra={}
for col in (reader.fieldnames or []):
    vals=Counter((r.get(col) or '').strip() for r in all_rows)
    if 1<len(vals)<=40: extra[col]=dict(vals.most_common(40))
rp=pathlib.Path('data/factory-regions.json')
grid=[[a,round((y+.5)*.004,4),round((x+.5)*.005,4),{KINDS.index(k):n for k,n in c.items()}] for (a,y,x),c in sorted(cells.items())]
if not rp.exists() or json.loads(rp.read_text()).get('date','')<=date: rp.write_text(json.dumps(dict(date=date,total=source_total,columns=reader.fieldnames,small=extra,kinds=KINDS,parkGeo={k:[v[0],round(v[1]/v[0],5),round(v[2]/v[0],5)] for k,v in park_geo.items()},grid=grid,regions=out),ensure_ascii=False,separators=(',',':')))
p=pathlib.Path('data/park-companies.json')
if p.exists() and re.sub(r'\D','',str(json.loads(p.read_text()).get('date','')))>=re.sub(r'\D','',date): raise SystemExit(0)  # Keep the verified snapshot if the source date is not newer.
p.parent.mkdir(exist_ok=True)
# 공개 폴더에는 회사명과 주소를 두지 않는다. 회사 명단은 비공개 저장소 park-files의 data/park-companies-full.json(관리자만)
p.write_text(json.dumps(dict(date=date,items=[dict(park=i['park'],industry=i['industry']) for i in items],sourceTotal=source_total),ensure_ascii=False))
print(len(items),date)
