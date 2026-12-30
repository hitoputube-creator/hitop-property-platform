# 필지 지도 공용 도구: scripts/lots/<단지>.json → park/<단지>-lots.svg. 저장소 맨 위에서 `python3 scripts/build_lots_svg.py seonyu`
# json: title, src(자료 출처), view[x,y,w,h], scale, lots[[이름, ㎡, 업종코드, 용지, [[x,y]…]]], areas{cg 녹지, cw 물, cs 지원·공공}, bound, texts[[x,y,글]], col{업종: 색}(없으면 아래 색)
import json,sys
COL={'C10':'#8fb0ff','C10 C11':'#b3c8ff','C13':'#ffc08a','C17':'#ffdf7a','C18':'#d3a67c','C20':'#d9a6ee','C21':'#7fb8e6','C22':'#c4f58c','C23':'#a9d6cf','C24':'#eeec7c','C25':'#83d98a','C26':'#ff9fd6','C27':'#a5eeee','C28':'#f5f07a','C29':'#8fdcff','C30':'#96e6ec','C32':'#ffc9fb','C33':'#ffa184','C34':'#c9d3a0','E38':'#83c9a2','H52':'#cfd2d6','J58':'#ffdcb8'}
EXTRA=['#e3c58f','#b7b1e8','#c79be0','#e9b48a','#9fd9b4','#dfe07f','#bcd4ff','#93dcc3','#c5b8ff','#f3b8d2','#8ec6d8','#d8b26a','#e8a6a0','#a8c97f','#f0d6a8','#b9c4d6','#d5a3c4','#9bb8e8','#c9e2a6','#e6c9f2','#a7d8e8','#d9cbb0','#f2c1b0','#b0e0c8']
def cen(p):
    s=cx=cy=0
    for i in range(len(p)):
        (a,b),(c,d)=p[i],p[(i+1)%len(p)];w=a*d-c*b;s+=w;cx+=(a+c)*w;cy+=(b+d)*w
    return cx/3/s,cy/3/s
def inside(p,x,y):
    r=False
    for i in range(len(p)):
        (a,b),(c,d)=p[i],p[i-1]
        if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a:r=not r
    return r
def span(p,x,y,dx,dy):
    t=[0,0]
    for k,s in enumerate((1,-1)):
        while t[k]<400 and inside(p,x+dx*s*(t[k]+1),y+dy*s*(t[k]+1)): t[k]+=1
    return 2*min(t)
def build(slug):
    d=json.load(open(f'scripts/lots/{slug}.json',encoding='utf-8'));K=d['scale'];X,Y,W,H=d['view']
    f=lambda p:[((x-X)*K,(y-Y)*K) for x,y in p]; t=lambda p:' '.join(f'{x:.0f},{y:.0f}' for x,y in f(p))
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" class="lmap lmap-b2 lmap-ch lmap-sc" viewBox="0 0 {W*K:.0f} {H*K:.0f}" role="group" aria-label="{d["title"]} 필지 지도. 업종배치계획도와 토지대장을 바탕으로 그린 약도">']
    o+=[f'<polygon class="cb" points="{t(p)}"/>' for p in d.get('bound',[])]
    for c in ('cg','cw','cs'): o+=[f'<polygon class="{c}" points="{t(p)}"/>' for p in d['areas'].get(c,[])]
    ks=sorted({l[2] for l in d['lots'] if l[2]},key=lambda k:(k.count(' '),k)); ex=iter(EXTRA); col={k:d.get('col',{}).get(k) or COL.get(k) or next(ex) for k in ks}
    for n,m,k,u,p in d['lots']:
        q=f(p);x,y=cen(q)
        if not inside(q,x,y): x,y=max(((sum(a)/3,sum(b)/3) for a,b in [zip(*[q[i],q[(i+1)%len(q)],q[(i+2)%len(q)]]) for i in range(len(q))] if inside(q,sum(a)/3,sum(b)/3)),key=lambda c:span(q,*c,1,0))
        s=n.split(' ')[-1]; w=span(q,x,y,1,0)*.92; h=span(q,x,y,0,1)*.9; one=min(17,w/(len(s)*.57),h); ls=[s]
        if '-' in s and one<13:
            a,b=s.split('-'); two=min(15,w/(len(a)*.57),h/2.1)
            if two>one: ls=[a,'-'+b]; one=two
        fs=max(6,int(one)); c='i' if u in('산업시설','물류시설') else 'p' if u=='주차장' else 's'
        if one<5.5: ls=[] # 자투리 필지는 번호 생략(누르면 나온다)
        tx=''.join(f'<tspan x="{x:.0f}" y="{y+fs*.36+(i-(len(ls)-1)/2)*fs*1.02:.0f}">{v}</tspan>' for i,v in enumerate(ls))
        fill=col[k] if k else d.get('col',{}).get(u) or ('#dfe3e8' if c=='p' else '#fbfbfa')
        o.append(f'<g class="lot u-{c}" style="--c:{fill}" data-lot="{n}" data-use="{u}" data-ind="{k}"'+(f' data-m2="{m}"' if m else '')+f' tabindex="0" role="button" aria-label="{n}"><polygon points="{t(p)}"/><text style="--f:{fs}px;font-size:{fs}px">{tx}</text></g>')
    for x,y,s in d.get('texts',[]): o.append(f'<text class="nt" x="{(x-X)*K:.0f}" y="{(y-Y)*K:.0f}">{s}</text>')
    open(f'park/{slug}-lots.svg','w',encoding='utf-8').write('\n'.join(o+['</svg>'])+'\n'); print(slug,len(d['lots']),'필지, 업종 조합',len(ks))
if __name__=='__main__': [build(s) for s in sys.argv[1:]]
