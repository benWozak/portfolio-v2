import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'

// Shared pieces of the Old World Marshal thumbnails. See README.md.
process.chdir(import.meta.dirname)
export const art=JSON.parse(readFileSync('art.json','utf8'))
export const C={paper:'#f4eee2',deep:'#e7dfcf',ink:'#1d1a16',night:'#12100e',ox:'#8c1d18',red:'#c2423a',bone:'#e2d6bc',brass:'#a87a1e',shaft:'#b9ad94'}
export const W=2400,H=1240
export function rng(seed){let a=seed;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const css=`
@font-face{font-family:Fell;src:url(assets/im-fell-english-latin-400-normal.woff2)}
@font-face{font-family:FellSC;src:url(assets/im-fell-english-sc-latin-400-normal.woff2)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${C.night}}
body{position:relative;font-family:Fell;color:${C.paper}}
.ph{position:absolute;transform-style:preserve-3d}
.ph i{position:absolute;inset:0;border-radius:13.5%/6.3%;display:block}
.ph .f{position:absolute;inset:0;border-radius:13.5%/6.3%;background:#0c0b0a;padding:2.6%;box-shadow:inset 0 0 0 2px #5d5348}
.ph .s{position:relative;width:100%;height:100%;border-radius:11.5%/5.3%;overflow:hidden;background:#f3eee2}
.ph .s::before{content:'';display:block;aspect-ratio:375/40}
.ph .s::after{content:'';position:absolute;top:1.1%;left:36%;width:28%;aspect-ratio:3.7/1;border-radius:99px;background:#0c0b0a}
.ph img{width:100%;display:block;margin-top:-1px;clip-path:inset(4px 0 0 0)}
.fl i,.fl .f{border-radius:6.3%/13.5%!important}.fl .f{padding:1.2%!important}.fl .s{border-radius:5.3%/11.5%;display:flex}.fl .s::before{flex:none;width:4.7%;aspect-ratio:auto}.fl .s::after{top:36%;left:1.1%;width:auto;height:28%;aspect-ratio:1/3.7}.fl img{width:95.3%;height:100%}`
// A phone with real thickness: stacked plates behind the face.
export function phone(img,{x,y,w,t='',edge=C.ox,depth=26,z=1,shadow=true,flat=false}){
  const h=flat?w/2.2059:w*2.2059
  let p=''
  for(let i=depth;i>0;i-=2)p+=`<i style="transform:translateZ(${-i}px);background:${i>depth-4||i<4?shade(edge,-.25):edge}"></i>`
  const sh=shadow?`<i style="transform:translateZ(${-depth-1}px) translate(-30px,46px);background:#000;filter:blur(38px);opacity:.6"></i>`:''
  return `<div class="ph${flat?" fl":""}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z};transform:${t}">${sh}${p}<div class="f"><div class="s"><img src="assets/${img}.webp"></div></div></div>`}
export function shade(hex,k){const n=parseInt(hex.slice(1),16);const f=v=>Math.max(0,Math.min(255,Math.round(k<0?v*(1+k):v+(255-v)*k)));return `rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`}
export const sym=(n,x,y,s,fill,extra='')=>`<path transform="translate(${x} ${y}) scale(${s/512})" d="${art.symbols[n]}" fill="${fill}" ${extra}/>`
export const crest=(x,y,s)=>`<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="76 20 360 352" overflow="visible">${art.crest}</svg>`
// One rank of spearmen on a ridge: helmets, spears, pennants, standards.
function ridge(x,base,amp,ph){return base+Math.sin(x/310+ph)*amp+Math.sin(x/127+ph*2)*amp*.28}
function rank(r,{base,amp,ph,step,len,col,flag,every,standards=[]}){
  let s='',hill=`M0 ${H}`
  for(let x=0;x<=W;x+=12)hill+=` L${x} ${ridge(x,base,amp,ph).toFixed(1)}`
  for(let x=-10;x<W+20;x+=step*(.75+r()*.5)){
    const y=ridge(x,base,amp,ph),L=len*(.82+r()*.3),a=(r()-.5)*9+3,k=step/22
    s+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})"><rect x="${-1.7*k}" y="${-L}" width="${3.4*k}" height="${L}" fill="${col}"/><path d="M0 ${-L-26*k} L${6.5*k} ${-L-4*k} L0 ${-L+5*k} L${-6.5*k} ${-L-4*k}Z" fill="${col}"/>`
    if(r()<every)s+=`<path d="M0 ${-L+14*k} L${62*k} ${-L+20*k} L${44*k} ${-L+29*k} L${60*k} ${-L+40*k} L0 ${-L+42*k}Z" fill="${flag[Math.floor(r()*flag.length)]}"/>`
    s+=`</g><path d="M${x-9*k} ${y+12*k} V${y-9*k} Q${x} ${y-25*k} ${x+9*k} ${y-9*k} V${y+12*k}Z" fill="${col}"/>`}
  for(const q of standards){const y=ridge(q.x,base,amp,ph),h=q.h,w=q.w
    s+=`<g transform="translate(${q.x} ${y}) rotate(${q.a||0})"><rect x="-4" y="${-h}" width="8" height="${h}" fill="${col}"/><path d="M0 ${-h-34} L10 ${-h-8} L0 ${-h+4} L-10 ${-h-8}Z" fill="${col}"/><rect x="${-w/2-10}" y="${-h+12}" width="${w+20}" height="7" fill="${col}"/><path d="M${-w/2} ${-h+18} H${w/2} V${-h+18+w*1.35} L${w/4} ${-h+18+w*1.2} L0 ${-h+18+w*1.45} L${-w/4} ${-h+18+w*1.2} L${-w/2} ${-h+18+w*1.35}Z" fill="${q.c}"/>${sym(q.s,-w*.34,-h+18+w*.2,w*.68,q.i)}</g>`}
  return s+`<path d="${hill} L${W} ${H}Z" fill="${col}"/>`}
export function scene({sun={x:1200,y:430,r:330},lines=true,seed=7}={}){
  const r=rng(seed);let l=''
  // Engraver's sky: horizontal strokes that swell toward the horizon.
  if(lines)for(let y=10,i=0;y<900;y+=13,i++){const k=y/900;let d=`M0 ${y}`;for(let x=0;x<=W;x+=60)d+=` L${x} ${(y+Math.sin(x/240+i*.35)*4+Math.sin(x/90+i)*1.3).toFixed(1)}`;l+=`<path d="${d}" stroke="${C.night}" stroke-width="${(8.2-6.6*k).toFixed(1)}" fill="none" opacity=".62"/>`}
  let rays='';for(let i=0;i<72;i++){const a=i/72*Math.PI*2,r1=sun.r+22,r2=sun.r+(i%2?74:130);rays+=`<path d="M${sun.x+Math.cos(a-.011)*r1} ${sun.y+Math.sin(a-.011)*r1} L${sun.x+Math.cos(a)*r2} ${sun.y+Math.sin(a)*r2} L${sun.x+Math.cos(a+.011)*r1} ${sun.y+Math.sin(a+.011)*r1}Z" fill="${C.bone}"/>`}
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;left:0;top:0">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1512"/><stop offset=".42" stop-color="${C.ox}"/><stop offset=".72" stop-color="#b93a2c"/></linearGradient>
<filter id="rough" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs>
<g filter="url(#rough)"><rect width="${W}" height="${H}" fill="url(#sky)"/>${l}<circle cx="${sun.x}" cy="${sun.y}" r="${sun.r}" fill="${C.bone}"/>${rays}
${rank(r,{base:800,amp:26,ph:1,step:15,len:120,col:'#5b1713',flag:['#7d231c'],every:.1})}
${rank(r,{base:905,amp:30,ph:2.6,step:22,len:190,col:'#35110e',flag:[C.red,'#7d231c'],every:.14,standards:[{x:250,h:330,w:105,a:-2,c:C.red,s:'RI',i:'#35110e'},{x:2140,h:330,w:105,a:3,c:C.bone,s:'Sp',i:'#35110e'}]})}
${rank(r,{base:1045,amp:24,ph:.4,step:34,len:270,col:C.night,flag:[C.red,C.bone],every:.13})}</g></svg>`}
export const grain=`<svg width="${W}" height="${H}" style="position:absolute;inset:0;z-index:50;mix-blend-mode:overlay;opacity:.28;pointer-events:none"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 .9 0 0 0 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`
export async function render(name,body,extra=''){
  writeFileSync(`${name}.html`,`<!doctype html><meta charset=utf8><style>${css}${extra}</style>${body}`)
  execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--hide-scrollbars','--allow-file-access-from-files','--force-device-scale-factor=1',`--window-size=${W},${H}`,'--virtual-time-budget=4000',`--screenshot=${process.cwd()}/${name}.png`,`file://${process.cwd()}/${name}.html`],{stdio:'ignore',timeout:90000})
  await sharp(`${name}.png`).webp({quality:88}).toFile(`${name}.webp`)}
