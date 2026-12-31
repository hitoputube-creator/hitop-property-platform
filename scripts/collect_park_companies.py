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
# 공개 홈페이지에는 읍면동 합계와 전체 지도 격자 수만 저장한다.
from collections import Counter, defaultdict
def place(row):
    for key in ('지번주소','도로명주소'):
        m=re.search(r'파주시\s+([가-힣0-9]+[읍면])\s*([가-힣0-9]+리)?',row.get(key) or '')
        if m:return m.group(1),m.group(2) or ''
    for key in ('지번주소','도로명주소'):
        m=re.search(r'파주시\s+([가-힣0-9]+동)(?:\s|$)',row.get(key) or '') or re.search(r'\(([가-힣0-9]+동)[,)]',row.get(key) or '')
        if m:return m.group(1),''
    return '확인 필요',''
cells=Counter()
regions=defaultdict(lambda:dict(total=0,inPark=0,outside=0))
for row in all_rows:
    a,_=place(row)
    r=regions[a]
    r['total']+=1
    if (row.get('산업단지명') or '').strip():
        r['inPark']+=1
        continue
    r['outside']+=1
    try:
        la,lo=float(row['위도']),float(row['경도'])
        if 37.6<la<38.1 and 126.6<lo<127.1:
            cells[(a,int(la/0.004),int(lo/0.005))]+=1
    except (ValueError,TypeError,KeyError):
        pass
out=dict(sorted(regions.items(),key=lambda x:-x[1]['total']))
rp=pathlib.Path('data/factory-regions.json')
grid=[[a,round((y+.5)*.004,4),round((x+.5)*.005,4),n] for (a,y,x),n in sorted(cells.items())]
if not rp.exists() or json.loads(rp.read_text()).get('date','')<=date:
    rp.write_text(json.dumps(dict(date=date,total=source_total,grid=grid,regions=out),ensure_ascii=False,separators=(',',':')))
p=pathlib.Path('data/park-companies.json')
if p.exists() and re.sub(r'\D','',str(json.loads(p.read_text()).get('date','')))>=re.sub(r'\D','',date): raise SystemExit(0)  # Keep the verified snapshot if the source date is not newer.
p.parent.mkdir(exist_ok=True)
# 공개 폴더에는 회사명, 주소, 업종을 두지 않는다. 회사 명단은 비공개 저장소 park-files의 data/park-companies-full.json(관리자만)
p.write_text(json.dumps(dict(date=date,items=[dict(park=i['park']) for i in items],sourceTotal=source_total),ensure_ascii=False))
print(len(items),date)
