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
items=[];dates=[];source_total=0
for row in reader:
    source_total+=1
    date=(row.get('데이터기준일자') or '').strip()
    if date:dates.append(date)
    if not (row.get('산업단지명') or '').strip():continue
    items.append(dict(park=row['산업단지명'],name=row['회사명'],industry=row['업종명'],address=row.get('도로명주소') or row.get('지번주소','')))
if len(items)<100 or not dates: raise SystemExit('Incomplete dataset; retain previous data')
date=max(dates)
p=pathlib.Path('data/park-companies.json')
if p.exists() and re.sub(r'\D','',str(json.loads(p.read_text()).get('date','')))>=re.sub(r'\D','',date): raise SystemExit(0)  # Keep the verified snapshot if the source date is not newer.
p.parent.mkdir(exist_ok=True)
p.write_text(json.dumps(dict(date=date,items=items,sourceTotal=source_total),ensure_ascii=False))
print(len(items),date)
