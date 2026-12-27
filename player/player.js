{
const $=i=>document.getElementById(i),a=$('a');
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const fmt=s=>{s=Math.max(0,Math.floor(s||0));const h=s/3600|0,m=(s%3600)/60|0,x=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+x:m+':'+x};

// Books are kept in the browser's own database, on this device only.
const SER=(()=>{const L={'The Veil Gates':['Bound by Blood and Moon','Bound by Ice and Tide','Bound by Thorn and Twilight','Bound by Sand and Sun','Bound by Wing and Wave','Bound by Frost and Flame','Bound by Light and Shadow'],'Ulf the Unwilling':['The Last Raid',"The Silk King's Hostage",'The Worst Fight in England',"The King's Last Summer",'The Tide at Clontarf'],'The Threefold':['The Girl with Three Shadows','The Winter Door','The Seal Singer','The Water Horse','The Smith Under the Hill'],'Sir Bram the Unready':["The Dragon's Toothache"]};
  const k=t=>String(t||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim(),m={};let si=0;for(const s in L){L[s].forEach((t,i)=>m[k(t)]={s,n:i+1,o:si*100+i});si++}
  return t=>{const x=k(t);if(m[x])return m[x];for(const y in m)if(x.startsWith(y+' ')||x.includes(' '+y+' ')||x.endsWith(' '+y))return m[y];return null}})();
const serLine=t=>{const r=SER(t);return r?r.s+' · Book '+r.n:''};
const db=new Promise((ok,no)=>{let r;try{r=indexedDB.open('allan-s-audiobooks',1)}catch(e){return no(e)}r.onupgradeneeded=()=>{r.result.createObjectStore('info',{keyPath:'id'});r.result.createObjectStore('file')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});db.catch(()=>{});
const tx=async(stores,mode,fn)=>{const d=await db;return new Promise((ok,no)=>{const t=d.transaction(stores,mode),q=fn(t);t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};

// Read title, author, cover and chapters from the MP3's ID3 tag.
async function tags(f){
  const out={title:f.name.replace(/\.\w+$/,''),artist:'',cover:null,chapters:[]};
  const h=new Uint8Array(await f.slice(0,10).arrayBuffer());
  if(String.fromCharCode(h[0],h[1],h[2])!=='ID3')return out;
  const ver=h[3],sync=(b,i)=>b[i]<<21|b[i+1]<<14|b[i+2]<<7|b[i+3],int=(b,i)=>(b[i]*16777216)+(b[i+1]<<16|b[i+2]<<8|b[i+3]);
  const size=Math.min(sync(h,6),2e7),b=new Uint8Array(await f.slice(10,10+size).arrayBuffer());
  const text=d=>{const e=d[0],t=d.subarray(1);return new TextDecoder(e===1?(t[0]===254?'utf-16be':'utf-16le'):e===2?'utf-16be':e===3?'utf-8':'latin1').decode(t).replace(/\0[^]*$/,'').replace(/^\ufeff/,'').trim()};
  const frames=(d,fn)=>{let i=0;while(i+10<=d.length&&d[i]){const id=String.fromCharCode(...d.subarray(i,i+4)),n=ver===4?sync(d,i+4):int(d,i+4);if(!/^[A-Z0-9]{4}$/.test(id)||n<=0||i+10+n>d.length)break;fn(id,d.subarray(i+10,i+10+n));i+=10+n}};
  if(ver<3)return out;
  frames(b,(id,d)=>{
    if(id==='TIT2')out.title=text(d)||out.title;
    else if(id==='TPE1')out.artist=text(d);
    else if(id==='APIC'){let i=1;while(d[i])i++;const mime=new TextDecoder('latin1').decode(d.subarray(1,i));i+=2;if(d[0]===1||d[0]===2){while(i<d.length&&(d[i]||d[i+1]))i+=2;i+=2}else{while(d[i])i++;i++}out.cover=new Blob([d.slice(i)],{type:/^image\//.test(mime)?mime:'image/jpeg'})}
    else if(id==='CHAP'){let i=0;while(d[i])i++;i++;const c={s:int(d,i)/1000,e:int(d,i+4)/1000,t:''};frames(d.subarray(i+16),(k,x)=>{if(k==='TIT2')c.t=text(x)});out.chapters.push(c)}
  });
  out.chapters.sort((x,y)=>x.s-y.s);out.chapters.forEach((c,i)=>c.t=c.t||'Part '+(i+1));
  return out;
}

let bk=null,C=[],cur=-1,url='',want=0,drag=false,last=0,timer=null,sleepAt=0,sleepEnd=false,urls=[];
const place=id=>get('place:'+id,{t:0,d:0});
const save=()=>{if(bk&&!want&&a.duration)set('place:'+bk.id,{t:a.currentTime,d:a.duration})};

async function shelf(){
  let L=[];try{L=await tx(['info'],'readonly',t=>t.objectStore('info').getAll())||[]}catch{}
  L.sort((x,y)=>{const a=SER(x.title),b=SER(y.title);if(a&&b)return a.o-b.o;if(a||b)return a?-1:1;return get('used:'+y.id,0)-get('used:'+x.id,0)});urls.forEach(URL.revokeObjectURL);urls=[];
  $('books').replaceChildren(...L.map(x=>{
    const li=document.createElement('li');li.className='bk';let im;
    if(x.cover){im=document.createElement('img');const u=URL.createObjectURL(x.cover);urls.push(u);im.src=u;im.alt=''}else{im=document.createElement('div');im.className='ph'}
    const o=document.createElement('button');o.type='button';o.className='o';const b=document.createElement('b'),s=document.createElement('span');b.textContent=x.title;s.className='m';{const sl=serLine(x.title);if(sl){const q=document.createElement('span');q.className='sr2';q.textContent=sl;o.append(q)}}const p=place(x.id);
    s.textContent=p.t>5?'Continue at '+fmt(p.t)+(p.d?' of '+fmt(p.d):''):'Not started';o.append(b,s);
    o.onclick=async()=>{try{const f=await tx(['file'],'readonly',t=>t.objectStore('file').get(x.id));if(!f)throw 0;open(x,f)}catch{$('msg').textContent='This book is no longer stored here. Open the MP3 again, and it will continue where you stopped.'}};
    const r=document.createElement('button');r.type='button';r.textContent='Remove';let sure=0;r.onclick=async()=>{if(!sure){sure=1;r.textContent='Sure?';setTimeout(()=>{sure=0;r.textContent='Remove'},3000);return}try{await tx(['info','file'],'readwrite',t=>{t.objectStore('info').delete(x.id);t.objectStore('file').delete(x.id)})}catch{}shelf()};
    li.append(im,o,r);return li}));
}

function open(x,f){
  bk=x;C=x.chapters;cur=-1;$('lib').hidden=true;$('play').hidden=false;scrollTo(0,0);set('used:'+x.id,Date.now());
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);want=place(x.id).t||0;
  $('ti').textContent=x.title;if($('ser'))$('ser').textContent=serLine(x.title);const cu=x.cover?URL.createObjectURL(x.cover):'';$('cov').hidden=!cu;if(cu)$('cov').src=cu;$('ch').textContent=x.artist;$('pm').textContent='';
  $('cl').replaceChildren(...C.map((c,i)=>{const li=document.createElement('li'),b=document.createElement('button'),s=document.createElement('span'),m=document.createElement('small');b.type='button';s.textContent=c.t;m.textContent=Math.max(1,Math.round((c.e-c.s)/60))+' min';b.append(s,m);b.onclick=()=>{go(c.s);a.play()};li.append(b);return li}));
  $('pv').hidden=$('nx').hidden=!C.length;
  a.src=url;rate(get('rate',1));
  if('mediaSession'in navigator){const M=navigator.mediaSession;M.metadata=new MediaMetadata({title:x.title,artist:x.artist||'Allan S',artwork:cu?[{src:cu,type:x.cover.type}]:[]});
    const on=(k,fn)=>{try{M.setActionHandler(k,fn)}catch{}};on('play',()=>a.play());on('pause',()=>a.pause());on('seekbackward',()=>go(a.currentTime-15));on('seekforward',()=>go(a.currentTime+30));on('previoustrack',()=>go(a.currentTime-15));on('nexttrack',()=>go(a.currentTime+30))}
}
const go=t=>{const d=a.duration||1e9;t=Math.min(Math.max(0,t),d-.5);if(a.readyState)a.currentTime=t;else want=t;draw()};
const seg=()=>cur>=0?[C[cur].s,Math.min(C[cur].e,a.duration||C[cur].e)]:[0,a.duration||0];
function draw(){
  const t=want||a.currentTime;let i=C.length?C.findIndex(c=>t<c.e-.02):-1;if(C.length&&i<0)i=C.length-1;
  if(i!==cur){if(sleepEnd&&cur>=0&&i===cur+1){a.pause();sleep(0)}cur=i;[...$('cl').querySelectorAll('button')].forEach((b,j)=>b.setAttribute('aria-current',j===i))}
  if(cur>=0)$('ch').textContent=C[cur].t;const[s,e]=seg();
  if(!drag)$('sk').value=e>s?(t-s)/(e-s)*1000:0;$('t1').textContent=fmt(t-s);$('t2').textContent='-'+fmt(e-t);$('left').textContent=a.duration?fmt(a.duration-t)+' left':'';
}
a.addEventListener('loadedmetadata',()=>{if(want){const w=want;want=0;a.currentTime=w<a.duration-5?w:0}draw()});
a.addEventListener('timeupdate',()=>{draw();if(Math.abs(a.currentTime-last)>2){last=a.currentTime;save()}});
a.addEventListener('play',()=>$('pp').textContent='Pause');a.addEventListener('pause',()=>{$('pp').textContent='Play';save()});
a.addEventListener('ended',()=>{set('place:'+bk.id,{t:0,d:a.duration});$('pm').textContent='The end. Thank you for listening.'});
a.addEventListener('error',()=>{if(bk)$('pm').textContent='This file could not be played. Try downloading it again.'});
addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>document.hidden&&save());
$('pp').onclick=()=>a.paused?a.play().catch(()=>{}):a.pause();$('bw').onclick=()=>go(a.currentTime-15);$('fw').onclick=()=>go(a.currentTime+30);
$('pv').onclick=()=>go(a.currentTime-C[cur].s>4||cur===0?C[cur].s:C[cur-1].s);$('nx').onclick=()=>{if(cur<C.length-1)go(C[cur+1].s)};
$('sk').oninput=()=>{drag=true;const[s,e]=seg();$('t1').textContent=fmt($('sk').value/1000*(e-s))};$('sk').onchange=()=>{const[s,e]=seg();drag=false;go(s+$('sk').value/1000*(e-s-.5))};
const R=[1,1.25,1.5,1.75,.85];function rate(r){a.defaultPlaybackRate=a.playbackRate=r;$('sp').textContent='Speed '+r+'×';set('rate',r)}$('sp').onclick=()=>rate(R[(R.indexOf(a.playbackRate)+1)%R.length]);
const S=[0,15,30,60,'end'];let si=0;function sleep(i){si=i;const v=S[i];clearInterval(timer);sleepEnd=v==='end';if(v>0){sleepAt=Date.now()+v*6e4;timer=setInterval(()=>{if(Date.now()>=sleepAt){a.pause();sleep(0)}},1000)}$('sl').textContent=!v?'Sleep off':v==='end'?'Chapter end':v+' min'}
$('sl').onclick=()=>{let i=(si+1)%S.length;if(S[i]==='end'&&!C.length)i=0;sleep(i)};
$('back').onclick=()=>{save();a.pause();$('play').hidden=true;$('lib').hidden=false;sleep(0);shelf()};
$('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;$('msg').textContent='Opening…';
  try{
    if(/\.zip$/i.test(f.name)){$('msg').textContent='That is a zip file. Choose the MP3 instead.';return}
    const t=await tags(f),x={id:t.title+'|'+f.size,...t};
    open(x,f);$('pm').textContent='Saving the book on this device…';
    try{navigator.storage?.persist?.()}catch{}
    try{await tx(['info','file'],'readwrite',q=>{q.objectStore('info').put(x);q.objectStore('file').put(f,x.id)});$('pm').textContent='Saved. Next time, just open this page.'}
    catch{$('pm').textContent='There was no room to keep the book here. You can still listen. Open the same MP3 next time, and it continues where you stopped.'}
    $('msg').textContent='';
  }catch{$('msg').textContent='This file could not be opened. Choose the MP3 you downloaded.'}
};
let ask=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('inst').hidden=false});addEventListener('appinstalled',()=>$('inst').hidden=true);$('inst').onclick=()=>{ask?.prompt();$('inst').hidden=true};
shelf();
if('serviceWorker'in navigator&&document.querySelector('link[rel=manifest]'))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
