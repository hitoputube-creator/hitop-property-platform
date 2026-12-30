/* 자료 찾기: data/find.js 목록에서 바로 찾아 보여 준다 */
(function(){
  var box=document.querySelector('.find'); if(!box) return;
  var L=window.HITOP_FIND||[],form=box.querySelector('form'),inp=box.querySelector('input'),res=box.querySelector('.res'),cap=8;
  var norm=function(s){return String(s||'').toLowerCase().replace(/[\s·,()]/g,'')};
  var rows=L.map(function(x){return{t:x[0],u:x[1],c:x[2],d:x[3],nt:norm(x[0]),na:norm(x.join(' ').replace(x[1],''))}});
  function el(n,t){var e=document.createElement(n);if(t!=null)e.textContent=t;return e}
  function title(t,w){
    var b=el('b'),low=t.toLowerCase(),hit=w.filter(function(k){return low.indexOf(k)>=0})[0];
    if(!hit){b.textContent=t;return b}
    var i=low.indexOf(hit);b.append(t.slice(0,i),el('mark',t.slice(i,i+hit.length)),t.slice(i+hit.length));return b;
  }
  function find(q){
    var w=q.toLowerCase().split(/\s+/).filter(Boolean),n=w.map(norm).filter(Boolean),all=norm(q);
    if(!n.length) return [];
    var score=function(r,need){var s=0,m=0;n.forEach(function(k){if(r.nt.indexOf(k)>=0){s+=6;m++}else if(r.na.indexOf(k)>=0){s+=2;m++}});if(r.nt.indexOf(all)>=0)s+=6;else if(r.na.indexOf(all)>=0)s+=2;return m>=need?s:0};
    var get=function(need){return rows.map(function(r,i){return[score(r,need),i,r]}).filter(function(x){return x[0]}).sort(function(a,b){return b[0]-a[0]||a[1]-b[1]}).map(function(x){return x[2]})};
    var out=get(n.length);return out.length?out:get(1);
  }
  function draw(more){
    var q=inp.value.trim();res.replaceChildren();
    if(!q){res.hidden=true;return}
    var out=find(q),w=q.toLowerCase().split(/\s+/),p=el('p');
    if(!out.length){
      p.append('‘'+q+'’에 맞는 자료가 없습니다. 다른 말로 찾아보시거나 ');var a=el('a','031-949-8969');a.href='tel:031-949-8969';a.className='call';p.append(a,'로 물어보세요.');res.append(p);res.hidden=false;return;
    }
    p.textContent='자료 '+out.length+'건';res.append(p);
    var ul=el('ul');out.slice(0,more?99:cap).forEach(function(r){var li=el('li'),a=el('a');a.href=r.u;a.append(title(r.t,w),el('span',r.c));if(r.d)a.append(el('small',r.d));li.append(a);ul.append(li)});
    res.append(ul);
    if(!more&&out.length>cap){var m=el('p'),b=el('a','나머지 '+(out.length-cap)+'건 더 보기');b.href='#';b.className='call';b.addEventListener('click',function(e){e.preventDefault();draw(true)});m.append(b);res.append(m)}
    res.scrollTop=0;res.hidden=false;
    var top=form.getBoundingClientRect().top;if(top>innerHeight*.4)scrollBy({top:top-100,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  }
  inp.addEventListener('input',function(){draw()});
  inp.addEventListener('focus',function(){if(inp.value)draw()});
  form.addEventListener('submit',function(e){e.preventDefault();draw();var a=res.querySelector('ul a');if(a)a.focus();else inp.focus()});
  box.querySelectorAll('.hot button').forEach(function(b){b.addEventListener('click',function(){inp.value=b.textContent;inp.focus({preventScroll:true});draw()})});
  var go=document.querySelector('.band-go h2 a');
  if(go)go.addEventListener('click',function(e){if(!res.hidden)e.preventDefault()}); /* 결과가 열려 있으면 첫 클릭은 닫기만 */
  document.addEventListener('click',function(e){if(!box.contains(e.target))res.hidden=true});
  box.addEventListener('keydown',function(e){
    if(e.key==='Escape'){res.hidden=true;inp.focus();res.hidden=true;return}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    var a=[].slice.call(res.querySelectorAll('ul a'));if(res.hidden||!a.length)return;e.preventDefault();
    var i=a.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1);(i<0?inp:a[Math.min(i,a.length-1)]).focus();
  });
  document.querySelectorAll('a[href="#find"]').forEach(function(a){a.addEventListener('click',function(){setTimeout(function(){inp.focus({preventScroll:true})},60)})});
})();
