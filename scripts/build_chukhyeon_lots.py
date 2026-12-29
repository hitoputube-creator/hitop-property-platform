# 축현 필지 지도(park/chukhyeon-lots.svg). 필지 모양은 토지이용계획도, 업종은 업종배치계획도(변경, 경기도 고시 제2025-187호)에서 뽑는다. 저장소 맨 위에서 실행.
# data-m2: 고시에 면적이 나온 필지(업종에 1필지뿐). data-py: 도면으로 잰 뒤 업종별 고시 면적 합계에 맞춘 추정 평수.
import cv2,numpy as np
K=2376/2408
a=cv2.imread('images/parks/chukhyeon-landuse.jpg').astype(int); im=cv2.resize(cv2.imread('images/parks/chukhyeon-industry.jpg'),(2376,1504),interpolation=cv2.INTER_AREA).astype(int)
near=lambda c,t:((abs(a[...,2]-c[0])<t)&(abs(a[...,1]-c[1])<t)&(abs(a[...,0]-c[2])<t)).astype('uint8')
def comps(c,mn,t=40):
    m=near(c,t); m[:,1740:]=0
    n,l,st,ce=cv2.connectedComponentsWithStats(m,connectivity=4); return [(l==i).astype('uint8') for i in range(1,n) if st[i][4]>mn]
L='''994 1025 322|995 1131 287|993 1040 385|996 1157 351|992 1070 442|997 1177 410|991 1082 506|998 1185 468|999 1191 519|990 1069 555|989 1040 597|988 1010 636|986 926 666|987 986 684|1000 1170 568|1001 1145 607|1002 1121 648|1003 1078 720|1007 1250 576|1006 1210 643|1005 1166 717|1004 1127 772|942 787 719|943-1 735 780|943 653 807|944 731 888|945 641 922|946 669 1007|949 763 1002|948 781 1085|947 820 1143|952-1 894 757|952 853 802|954 839 873|955 862 928|955-1 937 905|956 987 890|957 1025 880|958 1074 864|961 868 1012|962 911 1000|963 949 988|964 991 971|965 1038 956|966 1086 940|967 1130 922|968 1172 912|969 887 1077|970 933 1062|971 977 1048|972 1030 1033|973 1090 1013|974 1150 994|975 1197 972|976 1237 948|977 934 1194|978 1036 1188|979 1135 1157|980 1131 1091|982 1052 1112|983 999 1130|1016 1336 624|1017 1306 675|1018 1360 715|1019 1404 742|1021 1414 679|1022 1487 741|1023 1468 810|1024 1415 907|1025 1343 1009|1008 1251 735|1009 1230 774|1010 1200 828|1011 1250 857|1012 1294 785|1013 1346 814|1015 1303 885'''
L=[(x.split()[0],int(float(x.split()[1])*K),int(float(x.split()[2])*K)) for x in L.split('|')]
LEG={'C10':(0,64,255),'C13':(255,128,0),'C17':(255,191,0),'C18':(148,74,0),'C20':(191,0,255),'C20 C22':(106,0,219),'C20 C29':(255,0,255),'C20 E38':(147,74,148),'C22':(128,255,0),'C24':(221,221,0),'C25':(0,184,0),'C25 C29':(128,191,255),'C25 C32 C33':(184,92,184),'C26':(255,0,191),'C31':(128,128,255),'C32':(255,128,255),'C16 C32':(148,148,0),'C33':(255,64,0),'E38':(0,148,74),'H52':(184,184,184),'J58':(255,191,128)}
A={'C10':(2,2768.6),'C13':(3,5576.2),'C17':(1,2722.4),'C18':(3,11795.2),'C20':(23,60468.4),'C20 C22':(2,4443.9),'C20 C29':(2,4343.4),'C20 E38':(1,2225.1),'C22':(1,3751.7),'C24':(9,20470.4),'C25':(8,18357.5),'C25 C29':(2,4723.5),'C25 C32 C33':(3,4744.4),'C26':(2,3144.9),'C31':(1,1882.6),'C32':(2,7818.7),'C16 C32':(1,4347.9),'C33':(2,4111.2),'J58':(2,2913.2),'E38':(5,11602.0),'H52':(2,3896.2)}
assert sum(v[0] for v in A.values())==77 and abs(sum(v[1] for v in A.values())-186107.4)<.05
P=comps((191,128,255),700); print('필지 조각',len(P),'이름',len(L))
lots=[]
for n,x,y in L:
    h=[i for i,p in enumerate(P) if p[y,x]]
    if len(h)!=1: print('!!',n,h); continue
    p=P[h[0]]; e=cv2.erode(p,np.ones((5,5),np.uint8)); px=im[e>0][:,::-1]
    d={k:(np.abs(px-np.array(c)).max(1)<34).sum() for k,c in LEG.items()}; k=max(d,key=d.get)
    if d[k]<.5*len(px): print('색 확인',n,k,round(d[k]/len(px),2))
    lots.append([n,p,k,h[0]])
assert len({l[3] for l in lots})==len(lots)==77
tot=sum(int(l[1].sum()) for l in lots); sc=186107.4/tot
for k,(c,m) in A.items():
    g=[l for l in lots if l[2]==k]; s=sum(int(l[1].sum()) for l in g)*sc
    print(f'{k:12s} 필지 {len(g)}/{c} 면적비 {s/m:.3f}', '' if len(g)==c else [l[0] for l in g])
COL={'C10':'#8fb0ff','C13':'#ffc08a','C17':'#ffdf7a','C18':'#c9a07a','C20':'#d9a6ee','C20 C22':'#b19be8','C20 C29':'#f7a8f2','C20 E38':'#c3a0c6','C22':'#c4f58c','C24':'#eeec7c','C25':'#83d98a','C25 C29':'#b4d9ff','C25 C32 C33':'#deb3dc','C26':'#ff9fd6','C31':'#bcbcff','C32':'#ffc9fb','C16 C32':'#c9c987','C33':'#ffa184','E38':'#83c9a2','H52':'#cfd2d6','J58':'#ffdcb8'}
def poly(p,eps=1.6):
    q=cv2.dilate(p,np.ones((3,3),np.uint8)); c=max(cv2.findContours(q,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea)
    return cv2.approxPolyDP(c,eps,True)[:,0,:]
pt=lambda q:' '.join(f'{x},{y}' for x,y in q)
allm=np.zeros(a.shape[:2],np.uint8)
gr=comps((223,255,128),300)+comps((0,184,0),300); wt=comps((128,223,255),300)+comps((0,128,255),300); sp=comps((255,128,0),900); pk=comps((219,219,219),2500,14)
for p in [l[1] for l in lots]+gr+wt+sp+pk: allm|=p
hull=cv2.morphologyEx(np.pad(allm,60),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(45,45)))[60:-60,60:-60]
hp=poly(hull,2); x0,y0=hp.min(0); x1,y1=hp.max(0)
o=[f'<svg xmlns="http://www.w3.org/2000/svg" class="lmap lmap-b2 lmap-ch" viewBox="{x0-16} {y0-16} {x1-x0+32} {y1-y0+32}" role="group" aria-label="축현 산업단지 필지 지도. 업종배치계획도를 바탕으로 그린 약도">',f'<polygon class="cb" points="{pt(hp)}"/>']
o+=[f'<polygon class="cg" points="{pt(poly(p))}"/>' for p in gr]+[f'<polygon class="cw" points="{pt(poly(p))}"/>' for p in wt]
def g(n,p,u,k,col,ex):
    d=cv2.distanceTransform(p,cv2.DIST_L2,5); ys,xs=np.nonzero(d>=d.max()*.93); cx,cy=xs.mean(),ys.mean(); t=n
    M=cv2.moments(p); mx,my=M['m10']/M['m00'],M['m01']/M['m00']
    if p[int(my),int(mx)] and d[int(my),int(mx)]>d.max()*.75: cx,cy=mx,my
    fs=int(min(25,max(14,d.max()*2/(len(t)*.62)*1.02)))
    if u=='지원시설': t,fs='지원',18
    nm=n if u in('주차장','지원시설') else '축현리 '+n
    o.append(f'<g class="lot u-{ {"산업시설":"i","지원시설":"s","주차장":"p"}[u] }" style="--c:{col}" data-lot="{nm}" data-use="{u}" data-ind="{k}"{ex} tabindex="0" role="button" aria-label="{nm}"><polygon points="{pt(poly(p))}"/><text x="{cx:.0f}" y="{cy+fs*.36:.0f}" style="--f:{fs}px;font-size:{fs}px">{t}</text></g>')
for n,p,k,_ in lots:
    s=sum(int(l[1].sum()) for l in lots if l[2]==k)
    g(n,p,'산업시설',k,COL[k],f' data-m2="{A[k][1]}"' if A[k][0]==1 else f' data-py="{round(p.sum()/s*A[k][1]*.3025/10)*10}"')
g('지원시설',max(sp,key=lambda p:p.sum()),'지원시설','','#fbfbfa',' data-m2="1538"'); g('주차장',max(pk,key=lambda p:p.sum()),'주차장','','#dfe3e8',' data-m2="3674"')
open('park/chukhyeon-lots.svg','w',encoding='utf-8').write('\n'.join(o+['</svg>'])+'\n')
