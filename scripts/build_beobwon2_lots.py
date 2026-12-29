# 법원2 필지 지도(park/beobwon2-lots.svg)를 토지이용계획도에서 뽑는다. 저장소 맨 위에서 실행. 평수(data-py)는 도면으로 잰 추정값.
import cv2,numpy as np,json
from shapely.geometry import Polygon,LineString,Point
from shapely.ops import polygonize,unary_union
K=2000/1809
im=cv2.imread('images/parks/beobwon2-landuse.jpg').astype(int); b,g,r=im[...,0],im[...,1],im[...,2]
def near(c,t=45): return ((abs(r-c[0])<t)&(abs(g-c[1])<t)&(abs(b-c[2])<t)).astype('uint8')
def blocks(c,minA,box=None):
    m=near(c); m[:int(940*K),:int(720*K)]=0
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
    cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); out=[]
    for q in cs:
        if cv2.contourArea(q)<minA: continue
        a=cv2.approxPolyDP(q,2.2,True)[:,0,:]/K
        p=Polygon(a).buffer(0); out.append(p if p.geom_type=='Polygon' else max(p.geoms,key=lambda x:x.area))
    return out
pur=blocks((190,128,255),6000); blu=blocks((128,160,255),6000); ora=blocks((255,192,128),3000); gry=blocks((153,153,153),3000,1); 
ora=[Polygon([(1455,530),(1490,500),(1505,502),(1596,617),(1594,635),(1541,680),(1510,710),(1480,747),(1457,793),(1431,845),(1401,902),(1403,910),(1362,968),(1345,945),(1287,868),(1288,858),(1331,828),(1373,792),(1385,775),(1421,700),(1437,668),(1454,650),(1507,609),(1455,541)]),Polygon([(888,1232),(986,1156),(1008,1185),(1017,1212),(1012,1238),(1000,1253),(940,1299)])]
gry=[q for q in gry if q.centroid.x<1000 and q.centroid.y>1100]+[Polygon([(1332,625),(1420,556),(1435,558),(1465,596),(1463,612),(1420,652),(1391,700)])]
print([len(x) for x in(pur,blu,ora,gry)])
L=[((1099,349),(1192,468)),((1170,321),(1250,420)),((1255,311),(1307,376)),((1010,504),(1141,402)),((1081,447),(1133,512)),
((1232,468),(1326,588)),((1279,528),(1436,405)),((1311,407),(1405,526)),
((982,662),(1076,782)),((926,705),(1021,825)),((866,784),(945,885)),
((1025,865),(1227,1122)),((943,930),(1033,1045)),((932,1035),(990,990)),((975,1090),(1116,980)),((1018,1144),(1159,1034)),
((750,1075),(879,1240)),((796,1134),(903,1050)),((803,1034),(849,1092)),((843,1193),(949,1109)),
((538,1242),(718,1472)),((468,1296),(649,1526)),((405,1345),(586,1576)),((349,1410),(520,1628)),((351,1570),(626,1355)),
((745,1491),(814,1578)),((672,1549),(743,1637)),((600,1606),(672,1695)),((535,1657),(621,1763)),
((290,1708),(374,1644)),((485,1782),(380,1892)),
((1331,828),(1401,902)),((1373,792),(1431,845)),((1399,747),(1457,793)),((1421,700),(1480,747)),((1454,650),(1510,710)),((1493,620),(1541,680)),((1500,614.6),(1564,563.4)),((1487,583),(1538,545)),((1468,558),(1519,520)),
((948,1186),(1001,1252)),((918,1210),(970,1276))]
def ext(s,e=9):
    a,c=np.array(s[0],float),np.array(s[1],float);u=(c-a)/np.linalg.norm(c-a);return LineString([a-u*e,c+u*e])
lines=[ext(s) for s in L]
N={'산업2':{1:(1056,396),2:(1066,484),3:(1133,432),4:(1168,360),5:(1239,346),6:(1323,321)},'산업3':{1:(1204,568),2:(1292,468),3:(1336,528),4:(1369,407),5:(1414,467)},'산업4':{1:(1287,761)},
'산업5':{1:(935,806),2:(1001,738),3:(883,873),4:(1051,702)},'산업6':{1:(940,976),2:(984,1041),3:(1030,946),4:(1067,1071),5:(1124,1141),6:(1181,948)},
'산업7':{1:(746,1149),2:(796,1079),3:(854,1039),4:(872,1111),5:(914,1161)},'산업8':{1:(351,1474),2:(413,1412),3:(479,1367),4:(555,1313),5:(693,1286),6:(639,1428),7:(577,1481),8:(500,1527),9:(426,1581)},
'산업9':{1:(608,1686),2:(686,1627),3:(746,1563),4:(823,1489),5:(543,1731)},'산업10':{1:(307,1656),2:(357,1801),4:(463,1866)},
'지원1':{1:(1345,893),2:(1385,845),3:(1418,796),4:(1441,747),5:(1469,703),6:(1505,668),7:(1545,624),8:(1520,577),9:(1501,551),10:(1482,527)},'지원2':{1:(943,1272),2:(954,1216),3:(996,1204)}}
IND={'산업2-1':'C22 C24 C25 C29','산업2-5':'C22','산업4-1':'C10','산업5-1':'C10 C22 C25','산업5-3':'C10 C22 C25','산업5-2':'C22 C25','산업5-4':'C22 C25','산업6-1':'C10','산업6-2':'C10','산업6-3':'C20','산업7-1':'C13 C14','산업8-1':'C18','산업9-2':'C24','산업9-4':'C18 C20','산업10-2':'C17 C18 C25 C28 C29 C32','산업10-4':'C17 C18 C25 C28 C29 C32'}
DEF={'산업2':'C24 C25 C29','산업3':'C10','산업7':'C13'}
# 색은 업종별 배치계획도의 범례를 따른다(글자가 보이게 조금 옅게)
COL={'C10':'#f9ee7c','C13':'#e2f59a','C13 C14':'#bdcd6c','C18':'#f8b0ab','C18 C20':'#86dcc6','C20':'#ddae44','C22':'#cdf5f4','C22 C25':'#cfa8fa','C10 C22 C25':'#ae90dd','C24':'#8bdc5c','C24 C25 C29':'#7ae6ef','C22 C24 C25 C29':'#85abee','C25 C28 C29 C32':'#6ee6a8','C17 C18 C25 C28 C29 C32':'#a6ccb2','H52':'#f9c793'}
cells=[]
for p in pur+ora:
    near_=[l for l in lines if l.intersects(p)]
    cells+= [c.intersection(p) for c in polygonize(unary_union([p.exterior]+near_)) if c.area>150 and p.buffer(1).contains(c.representative_point())]
lots=[]
for z,d in N.items():
    for i,xy in d.items():
        h=[c for c in cells if c.contains(Point(xy))]
        if len(h)!=1: print('!!',z,i,len(h)); continue
        n=f'{z}-{i}'; use='지원시설' if z[:2]=='지원' else '산업시설'
        lots.append([n,use,h[0],'' if use=='지원시설' else IND.get(n,DEF.get(z,'C25 C28 C29 C32'))])
lots.append(['물류1','물류시설',max(blu,key=lambda x:x.area),'H52'])
for q in gry:
    c=q.centroid
    if 1300<c.x<1480: lots.append(['주차장1','주차장',q,''])
    elif 780<c.x<960: lots.append(['주차장2','주차장',q,''])
used=sum(l[2].area for l in lots if l[1] in('산업시설','지원시설')); print('cells',len(cells),'lots',len(lots),'uncovered',sum(c.area for c in cells)-used)
A=lambda u:sum(l[2].area for l in lots if l[1] in u)
ind=A(('산업시설','물류시설'));k=207765.3/ind
print('scale',k,'지원 추정',A(('지원시설',))*k,'(고시 16466.4) 주차장',A(('주차장',))*k,'(고시 5997.6)')
def mask(c,mn,t=45): return blocks(c,mn)
sw=[ '%s'%0 ]
gr=[p for c in((0,128,0),(191,255,128)) for p in blocks(c,900)]; wt=[p for c in((82,166,143),(0,92,128)) for p in blocks(c,900)]
pt=lambda p:' '.join(f'{x:.0f},{y:.0f}' for x,y in list(p.simplify(1.2).exterior.coords)[:-1])
hull=unary_union([l[2] for l in lots]+gr+wt).buffer(34,join_style=1).buffer(-26,join_style=1)
hs=[hull] if hull.geom_type=='Polygon' else list(hull.geoms)
x0,y0,x1,y1=hull.bounds
o=[f'<svg xmlns="http://www.w3.org/2000/svg" class="lmap lmap-b2" viewBox="{x0-24:.0f} {y0-24:.0f} {x1-x0+48:.0f} {y1-y0+48:.0f}" role="group" aria-label="법원2 산업단지 필지 지도. 토지이용계획도와 업종별 배치계획도를 바탕으로 그린 약도">']
o+=[f'<polygon class="cb" points="{pt(p)}"/>' for p in hs]+[f'<polygon class="cg" points="{pt(p)}"/>' for p in gr]+[f'<polygon class="cw" points="{pt(p)}"/>' for p in wt]
for n,u,p,i in lots:
    a=p.area*k*0.3025; xy=None
    for z,d in N.items():
        for j,v in d.items():
            if n==f'{z}-{j}': xy=v
    c=p.centroid if p.contains(p.centroid) else p.representative_point()
    t=n.replace('산업','').replace('지원','') if u in('산업시설','지원시설') else n
    fs=22 if u=='지원시설' else 30
    o.append(f'<g class="lot u-{ {"산업시설":"i","물류시설":"i","지원시설":"s","주차장":"p"}[u] }" style="--c:{COL[i] if i else "#fbfbfa" if u=="지원시설" else "#dfe3e8"}" data-lot="{n}" data-use="{u}" data-ind="{i}" data-py="{round(a/10)*10}" tabindex="0" role="button" aria-label="{n}"><polygon points="{pt(p)}"/><text x="{c.x:.0f}" y="{c.y+fs*.36:.0f}" style="font-size:{fs}px">{t}</text></g>')
o.append('</svg>'); open('park/beobwon2-lots.svg','w',encoding='utf-8').write('\n'.join(o)+'\n')




