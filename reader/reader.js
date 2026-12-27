{
const $=i=>document.getElementById(i);
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const toast=t=>{const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>e.hidden=true,2200)};

// Books are kept in the browser's own database, on this device only.
const SER=(()=>{const L={'The Veil Gates':['Bound by Blood and Moon','Bound by Ice and Tide','Bound by Thorn and Twilight','Bound by Sand and Sun','Bound by Wing and Wave','Bound by Frost and Flame','Bound by Light and Shadow'],'Ulf the Unwilling':['The Last Raid',"The Silk King's Hostage",'The Worst Fight in England',"The King's Last Summer",'The Tide at Clontarf'],'The Threefold':['The Girl with Three Shadows','The Winter Door','The Seal Singer','The Water Horse','The Smith Under the Hill'],'Sir Bram the Unready':["The Dragon's Toothache"]};
  const k=t=>String(t||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim(),m={};let si=0;for(const s in L){L[s].forEach((t,i)=>m[k(t)]={s,n:i+1,o:si*100+i});si++}
  return t=>{const x=k(t);if(m[x])return m[x];for(const y in m)if(x.startsWith(y+' ')||x.includes(' '+y+' ')||x.endsWith(' '+y))return m[y];return null}})();
const serLine=t=>{const r=SER(t);return r?r.s+' · Book '+r.n:''};
const db=new Promise((ok,no)=>{let r;try{r=indexedDB.open('allan-s-library',1)}catch(e){return no(e)}r.onupgradeneeded=()=>{r.result.createObjectStore('info',{keyPath:'id'});r.result.createObjectStore('file')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});db.catch(()=>{});
const tx=async(stores,mode,fn)=>{const d=await db;return new Promise((ok,no)=>{const t=d.transaction(stores,mode),q=fn(t);t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};

// --- A small zip reader (an EPUB is a zip file) ---
async function unzip(blob){
  const n=blob.size,tail=new DataView(await blob.slice(Math.max(0,n-66000)).arrayBuffer());let e=-1;
  for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('not a zip');
  const cnt=tail.getUint16(e+10,true),cdSize=tail.getUint32(e+12,true),cdOff=tail.getUint32(e+16,true);
  const cd=new DataView(await blob.slice(cdOff,cdOff+cdSize).arrayBuffer()),dec=new TextDecoder();const files={};let p=0;
  for(let k=0;k<cnt&&p+46<=cd.byteLength;k++){
    if(cd.getUint32(p,true)!==0x02014b50)break;
    const meth=cd.getUint16(p+10,true),csize=cd.getUint32(p+20,true),nl=cd.getUint16(p+28,true),xl=cd.getUint16(p+30,true),cl=cd.getUint16(p+32,true),off=cd.getUint32(p+42,true);
    const name=dec.decode(new Uint8Array(cd.buffer,cd.byteOffset+p+46,nl));files[name]={meth,csize,off};p+=46+nl+xl+cl}
  const read=async name=>{const f=files[name];if(!f)return null;const h=new DataView(await blob.slice(f.off,f.off+30).arrayBuffer());
    const start=f.off+30+h.getUint16(26,true)+h.getUint16(28,true),raw=blob.slice(start,start+f.csize);
    if(f.meth===0)return raw;if(f.meth!==8)throw new Error('method');
    return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()};
  return{files,read,text:async n=>{const b=await read(n);return b?b.text():null}};
}
const dirOf=p=>p.includes('/')?p.slice(0,p.lastIndexOf('/')+1):'';
const resolve=(base,href)=>{const parts=(dirOf(base)+href.split('#')[0]).split('/'),out=[];for(const s of parts){if(s==='..')out.pop();else if(s&&s!=='.')out.push(s)}return decodeURIComponent(out.join('/'))};
const xml=t=>new DOMParser().parseFromString(t,'application/xml');
const byTag=(d,t)=>[...d.getElementsByTagName('*')].filter(e=>e.localName===t);

async function parse(blob){
  const z=await unzip(blob);const cont=xml(await z.text('META-INF/container.xml'));
  const opfPath=byTag(cont,'rootfile')[0].getAttribute('full-path'),opf=xml(await z.text(opfPath));
  const man={};byTag(opf,'item').forEach(i=>man[i.getAttribute('id')]={href:resolve(opfPath,i.getAttribute('href')),type:i.getAttribute('media-type')||'',props:i.getAttribute('properties')||''});
  const spine=byTag(opf,'itemref').map(r=>man[r.getAttribute('idref')]).filter(Boolean).filter(m=>/html/.test(m.type)).map(m=>m.href);
  const title=(byTag(opf,'title')[0]?.textContent||'').trim()||blob.name?.replace(/\.epub$/i,'')||'Untitled';
  const author=(byTag(opf,'creator')[0]?.textContent||'').trim();
  let cov=Object.values(man).find(m=>/cover-image/.test(m.props));
  if(!cov){const mc=byTag(opf,'meta').find(m=>m.getAttribute('name')==='cover');if(mc)cov=man[mc.getAttribute('content')]}
  let cover=null;if(cov&&/^image\//.test(cov.type)){const b=await z.read(cov.href);if(b)cover=new Blob([b],{type:cov.type})}
  // Contents: EPUB 3 nav, or EPUB 2 ncx, or the spine itself
  let toc=[];const nav=Object.values(man).find(m=>/\bnav\b/.test(m.props));
  try{if(nav){const d=new DOMParser().parseFromString(await z.text(nav.href),'application/xhtml+xml');const n=byTag(d,'nav').find(x=>(x.getAttribute('epub:type')||x.getAttributeNS('http://www.idpf.org/2007/ops','type')||'')==='toc')||byTag(d,'nav')[0];
    if(n)toc=byTag(n,'a').map(a=>({t:a.textContent.replace(/\s+/g,' ').trim(),h:resolve(nav.href,a.getAttribute('href')||''),f:(a.getAttribute('href')||'').split('#')[1]||''}))}
    else{const nc=Object.values(man).find(m=>/ncx/.test(m.type));if(nc){const d=xml(await z.text(nc.href));toc=byTag(d,'navPoint').map(p=>{const s=byTag(p,'content')[0].getAttribute('src');return{t:(byTag(p,'text')[0]?.textContent||'').trim(),h:resolve(nc.href,s),f:s.split('#')[1]||''}})}}}catch{}
  toc=toc.filter(x=>x.t&&spine.includes(x.h)).map(x=>({...x,i:spine.indexOf(x.h)}));
  if(!toc.length)toc=spine.map((h,i)=>({t:'Section '+(i+1),h,i,f:''}));
  return{z,title,author,cover,spine,toc};
}

// --- Library ---
let urls=[];
const pos=id=>get('pos:'+id,{c:0,f:0});
async function shelf(){
  let L=[];try{L=await tx(['info'],'readonly',t=>t.objectStore('info').getAll())||[]}catch{}
  L.sort((x,y)=>{const a=SER(x.title),b=SER(y.title);if(a&&b)return a.o-b.o;if(a||b)return a?-1:1;return get('used:'+y.id,0)-get('used:'+x.id,0)});urls.forEach(URL.revokeObjectURL);urls=[];
  $('books').replaceChildren(...L.map(x=>{
    const li=document.createElement('li');li.className='bk';let im;
    if(x.cover){im=document.createElement('img');const u=URL.createObjectURL(x.cover);urls.push(u);im.src=u;im.alt=''}else{im=document.createElement('div');im.className='ph'}
    const o=document.createElement('button');o.type='button';o.className='o';const b=document.createElement('b'),s=document.createElement('span');b.textContent=x.title;s.className='m';{const sl=serLine(x.title);if(sl){const q=document.createElement('span');q.className='sr2';q.textContent=sl;o.append(q)}}
    const p=pos(x.id),n=(get('bm:'+x.id,[])).length,pct=x.n?Math.round((p.c+p.f)/x.n*100):0;
    s.textContent=(p.c||p.f>0.01?'Read '+Math.min(100,pct)+'%':'Not started')+(n?' · '+n+' bookmark'+(n>1?'s':''):'');o.append(b,s);
    o.onclick=async()=>{try{const f=await tx(['file'],'readonly',t=>t.objectStore('file').get(x.id));if(!f)throw 0;await open(x.id,f)}catch{$('msg').textContent='This book is no longer stored here. Open the EPUB again, and it will continue where you stopped.'}};
    const r=document.createElement('button');r.type='button';r.textContent='Remove';let sure=0;r.onclick=async()=>{if(!sure){sure=1;r.textContent='Sure?';setTimeout(()=>{sure=0;r.textContent='Remove'},3000);return}try{await tx(['info','file'],'readwrite',t=>{t.objectStore('info').delete(x.id);t.objectStore('file').delete(x.id)})}catch{}shelf()};
    li.append(im,o,r);return li}));
}

// --- Reading ---
let B=null,id='',ch=0,imgs=[],saving=0;
const clean=(doc,base)=>{
  const body=doc.body||doc.getElementsByTagName('body')[0];if(!body)return document.createDocumentFragment();
  body.querySelectorAll('script,style,link,iframe,object,embed,form,input,button,meta,base').forEach(e=>e.remove());
  body.querySelectorAll('*').forEach(e=>{[...e.attributes].forEach(a=>{if(/^on/i.test(a.name)||(/^(href|src|xlink:href)$/i.test(a.name)&&/^\s*javascript:/i.test(a.value)))e.removeAttribute(a.name)});e.removeAttribute('style')});
  const frag=document.createDocumentFragment();[...body.childNodes].forEach(n=>frag.appendChild(document.importNode(n,true)));return frag};
async function show(i,f=0,anchor=''){
  i=Math.max(0,Math.min(B.spine.length-1,i));ch=i;const href=B.spine[i];
  const t=await B.z.text(href);let d=new DOMParser().parseFromString(t,'application/xhtml+xml');if(d.getElementsByTagName('parsererror').length)d=new DOMParser().parseFromString(t,'text/html');
  imgs.forEach(URL.revokeObjectURL);imgs=[];const box=$('txt');box.replaceChildren(clean(d,href));
  for(const im of box.querySelectorAll('img,image')){const at=im.hasAttribute('src')?'src':(im.hasAttribute('href')?'href':'xlink:href');const s=im.getAttribute(at);if(!s||/^(data|https?):/.test(s))continue;try{const b=await B.z.read(resolve(href,s));if(b){const u=URL.createObjectURL(b);imgs.push(u);im.setAttribute(at,u)}}catch{}}
  box.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href');if(/^(https?:|mailto:)/.test(h)){a.target='_blank';a.rel='noopener';return}a.onclick=e=>{e.preventDefault();const target=resolve(href,h),k=B.spine.indexOf(target);if(k>=0)show(k,0,h.split('#')[1]||'')}});
  $('prev').disabled=i===0;$('next').disabled=i===B.spine.length-1;$('cnum').textContent=(i+1)+' / '+B.spine.length;
  const item=[...B.toc].reverse().find(x=>x.i<=i);$('where').textContent=item?item.t:B.title;
  [...$('tocl').querySelectorAll('button')].forEach(b=>b.setAttribute('aria-current',String(+b.dataset.i===(item?item.i:-1))));
  requestAnimationFrame(()=>{let y=0;if(anchor){const el=box.querySelector('#'+CSS.escape(anchor));if(el)y=el.getBoundingClientRect().top+scrollY-60}else y=f*Math.max(0,document.documentElement.scrollHeight-innerHeight);scrollTo(0,y);save();bar()});
}
const frac=()=>{const h=document.documentElement.scrollHeight-innerHeight;return h>0?Math.min(1,Math.max(0,scrollY/h)):0};
const save=()=>{if(B)set('pos:'+id,{c:ch,f:frac()})};
const bar=()=>{if(B)$('pos').style.width=((ch+frac())/B.spine.length*100)+'%'};
addEventListener('scroll',()=>{if(!B)return;bar();clearTimeout(saving);saving=setTimeout(save,300)},{passive:true});
addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>document.hidden&&save());

async function open(bid,blob){
  $('msg').textContent='Opening…';B=await parse(blob);id=bid;$('msg').textContent='';set('used:'+id,Date.now());
  $('tocl').replaceChildren(...B.toc.map(x=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=x.t;b.dataset.i=x.i;b.onclick=()=>{close();show(x.i,0,x.f)};li.append(b);return li}));
  $('lib').hidden=true;$('read').hidden=false;document.title=B.title;const p=pos(id);await show(p.c||0,p.f||0);marks();
}
function back(){save();$('read').hidden=true;$('lib').hidden=false;B=null;document.title='E-book reader · Allan S';scrollTo(0,0);shelf()}

// --- Bookmarks ---
const snippet=()=>{const ps=[...$('txt').querySelectorAll('p,h1,h2,h3,li')];const el=ps.find(e=>e.getBoundingClientRect().bottom>70)||ps[0];return el?el.textContent.replace(/\s+/g,' ').trim().slice(0,110):''};
function addMark(){const L=get('bm:'+id,[]);const item=[...B.toc].reverse().find(x=>x.i<=ch);L.push({c:ch,f:frac(),s:snippet(),t:item?item.t:'',d:Date.now()});L.sort((a,b)=>a.c-b.c||a.f-b.f);set('bm:'+id,L);marks();toast('Bookmark saved')}
function marks(){const L=get('bm:'+id,[]);$('nobm').hidden=L.length>0;
  $('bml').replaceChildren(...L.map((m,k)=>{const li=document.createElement('li');li.className='bm';const g=document.createElement('button');g.type='button';g.className='go';
    const s=document.createElement('small');s.textContent=(m.t||'Section '+(m.c+1))+' · '+new Date(m.d).toLocaleDateString();g.append(document.createTextNode(m.s?m.s+'…':'Bookmark'),s);g.onclick=()=>{close();show(m.c,m.f)};
    const r=document.createElement('button');r.type='button';r.textContent='Delete';r.onclick=()=>{const A=get('bm:'+id,[]);A.splice(k,1);set('bm:'+id,A);marks()};li.append(g,r);return li}))}

// --- Panels and settings ---
const panel=p=>{close();$(p).hidden=false};function close(){['toc','bms','opt'].forEach(p=>$(p).hidden=true)}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);
$('tocb').onclick=()=>panel('toc');$('mark').onclick=()=>panel('bms');$('optb').onclick=()=>panel('opt');$('addbm').onclick=()=>{addMark();close()};
$('back').onclick=back;$('prev').onclick=()=>show(ch-1,0);$('next').onclick=()=>show(ch+1,0);
const setFs=v=>{v=Math.max(14,Math.min(30,v));document.documentElement.style.setProperty('--fs',v+'px');set('fs',v)};setFs(get('fs',19));
$('fsm').onclick=()=>{const f=frac();setFs(get('fs',19)-1);scrollTo(0,f*(document.documentElement.scrollHeight-innerHeight))};
$('fsp').onclick=()=>{const f=frac();setFs(get('fs',19)+1);scrollTo(0,f*(document.documentElement.scrollHeight-innerHeight))};
const theme=t=>{document.body.className=t;set('theme',t);const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='light'?'#fbf8f1':t==='sepia'?'#f3e7cf':'#0d0b14'};theme(get('theme',''));
document.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>theme(b.dataset.th));
addEventListener('keydown',e=>{if(!B||e.target.closest?.('input'))return;if(e.key==='ArrowRight'&&e.altKey)show(ch+1,0);if(e.key==='ArrowLeft'&&e.altKey)show(ch-1,0);if(e.key==='Escape')close()});

$('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;$('msg').textContent='Opening…';
  try{
    if(!/\.epub$/i.test(f.name)&&f.type!=='application/epub+zip'){$('msg').textContent=/\.pdf$/i.test(f.name)?'That is a PDF. Choose the EPUB file instead.':'Choose the EPUB file you downloaded.';return}
    const b=await parse(f),bid=b.title+'|'+f.size,info={id:bid,title:b.title,author:b.author,cover:b.cover,n:b.spine.length};
    try{navigator.storage?.persist?.()}catch{}
    try{await tx(['info','file'],'readwrite',q=>{q.objectStore('info').put(info);q.objectStore('file').put(f,bid)})}catch{toast('No room to keep the book here. Your place is still saved.')}
    await open(bid,f);
  }catch(err){$('msg').textContent='This file could not be opened. Choose the EPUB you downloaded.'}
};
let ask=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('inst').hidden=false});addEventListener('appinstalled',()=>$('inst').hidden=true);$('inst').onclick=()=>{ask?.prompt();$('inst').hidden=true};
if(typeof DecompressionStream==='undefined')$('msg').textContent='This browser is too old to open e-books here. Please update it, or use Chrome or Safari.';
shelf();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

}
