{
const all=[...document.querySelectorAll('audio')],rates=[1,1.25,1.5,.85];
for(const a of all){const k='listen-'+a.id;
a.addEventListener('loadedmetadata',()=>{try{const t=+localStorage.getItem(k);if(t>5&&t<a.duration-10)a.currentTime=t}catch{}});
a.addEventListener('timeupdate',()=>{try{localStorage.setItem(k,a.currentTime)}catch{}});
a.addEventListener('ended',()=>{try{localStorage.removeItem(k)}catch{}});
a.addEventListener('play',()=>{all.forEach(b=>b!==a&&b.pause());if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:a.dataset.t+' · Chapter One',artist:'Allan S'})})}
for(const b of document.querySelectorAll('button')){const a=document.getElementById(b.dataset.a);let i=0;b.onclick=()=>{if('rate'in b.dataset){i=(i+1)%rates.length;a.playbackRate=rates[i];b.textContent='Speed '+rates[i]+'×'}else a.currentTime=Math.max(0,a.currentTime-15)}}
}
