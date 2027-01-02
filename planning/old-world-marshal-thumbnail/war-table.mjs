// "War table": the deployment planner's table, built in CSS 3D with the app's own colours and symbols.
import {C,W,H,phone,sym,crest,grain,render,shade} from './lib.mjs'
const TW=2160,TH=1440
const at=(x,y,z,inner,extra='')=>`<div style="position:absolute;left:${x}px;top:${y}px;transform:translateZ(${z}px);${extra}">${inner}</div>`
const svg=(w,h,inner)=>`<svg width="${w}" height="${h}" style="display:block;overflow:visible">${inner}</svg>`
// A box standing on the table: a top face, the front, and both sides.
const box=(x,y,w,h,t,top,side,a=0,z=0)=>`<div class="d3" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:translateZ(${z}px) rotateZ(${a}deg)">
<i style="inset:0;background:#000;filter:blur(14px);opacity:.5;transform:translate(-22px,20px) translateZ(1px)"></i>
<i style="left:0;top:${h}px;width:${w}px;height:${t}px;transform-origin:0 0;transform:rotateX(90deg);background:${shade(side,-.3)}"></i>
<i style="left:0;top:0;width:${t}px;height:${h}px;transform-origin:0 0;transform:rotateY(-90deg);background:${shade(side,-.5)}"></i>
<i style="left:${w}px;top:0;width:${t}px;height:${h}px;transform-origin:0 0;transform:rotateY(-90deg);background:${shade(side,-.5)}"></i>
<i style="left:0;top:0;width:${w}px;height:${h}px;transform:translateZ(${t}px)">${top}</i></div>`
const unit=(x,y,c,r,n,side,a=0)=>{const s=48,w=c*s,h=r*s,d=side==='d',f=d?C.ink:C.paper,k=d?C.paper:C.ink,sz=Math.min(h*.94,150)
 let m='';for(let i=0;i<c;i++)for(let j=0;j<r;j++)m+=`<rect x="${i*s}" y="${j*s}" width="${s}" height="${s}" fill="${f}" stroke="${d?'#5d5348':'#a59c8a'}" stroke-width="2.5"/>`
 return box(x,y,w,h,40,svg(w,h,`${m}<rect x="${w/2-sz*.6}" y="${h/2-sz*.5}" width="${sz*1.2}" height="${sz}" fill="${f}"/>${sym(n,w/2-sz/2,h/2-sz/2,sz,k)}<rect width="${w}" height="${h}" fill="none" stroke="${d?'#000':C.ink}" stroke-width="6"/>`),d?'#3a342c':'#cfc5b0',a)}
const blob=(s,f,st)=>{let d='';for(let k=0;k<18;k++){const q=k/18*6.283,rr=s*(k%2?.82:1);d+=`${k?'L':'M'}${s+Math.cos(q)*rr} ${s+Math.sin(q)*rr}`}return svg(2*s,2*s,`<path d="${d}Z" fill="${f}" stroke="${st}" stroke-width="5" stroke-linejoin="round"/>`)}
const tree=(x,y,s)=>at(x-s-14,y-s+14,2,blob(s,'#0000005c','none'),'filter:blur(7px)')+[0,1,2,3,4].map(i=>{const q=s*(1-i*.19);return at(x-q,y-q,26+i*26,blob(q,['#566b3c','#6c8350','#7f9560','#93a973','#a9bd8a'][i],'#435430'))}).join('')
const wood=(x,y,s,pts)=>at(x-s,y-s*.78,1,svg(2*s,1.56*s,`<ellipse cx="${s}" cy="${.78*s}" rx="${s}" ry="${.78*s}" fill="#cbd5b4" stroke="#566b3c" stroke-width="6"/>`))+pts.map(([a,b,r])=>tree(x+a*s,y+b*s,r*s)).join('')
// Hills are stacks of plates, so each step has a lip.
const hill=(x,y,s)=>[1,.72,.42].map((k,i)=>{const w=s*k,h=s*.68*k;let o='';for(let z=0;z<=24;z+=3)o+=at(x-w+i*12,y-h-i*8,i*26+z,svg(2*w,2*h,`<ellipse cx="${w}" cy="${h}" rx="${w}" ry="${h}" fill="${z<24?'#86693a':['#e2d0a6','#d8c292','#cdb47d'][i]}" ${z<24?'':'stroke="#86693a" stroke-width="5"'}/>`));return o}).join('')
const pip=(s,p)=>svg(s,s,`<rect width="${s}" height="${s}" rx="9" fill="${C.red}"/>${p.map(([a,b])=>`<circle cx="${a*s}" cy="${b*s}" r="${s*.1}" fill="${C.paper}"/>`).join('')}`)
const six=[[.27,.24],[.27,.5],[.27,.76],[.73,.24],[.73,.5],[.73,.76]],five=[[.27,.27],[.73,.27],[.5,.5],[.27,.73],[.73,.73]]
const die=(x,y,s,p,a)=>box(x,y,s,s,s,pip(s,p),C.red,a)
let grid='';for(let i=1;i<6;i++)grid+=`<path d="M${i*TW/6} 0V${TH}" stroke="#d0c3ab" stroke-width="5"/>`;for(let i=1;i<4;i++)grid+=`<path d="M0 ${i*TH/4}H${TW}" stroke="#d0c3ab" stroke-width="5"/>`
const river='M-20 470 C240 520 420 420 660 560 S 900 900 760 1100 S 620 1380 640 1480'
const ground=svg(TW,TH,`<rect width="${TW}" height="${TH}" fill="#efe5d4"/><rect width="${TW}" height="${TH/4}" fill="#e2d8c4"/><rect y="${TH*.75}" width="${TW}" height="${TH/4}" fill="#e2d8c4"/>${grid}<g fill="none"><path d="${river}" stroke="#42707f" stroke-width="96"/><path d="${river}" stroke="#bfd3d9" stroke-width="82"/><path d="${river}" stroke="#9dbdc6" stroke-width="5" stroke-dasharray="70 50"/></g>`)
// A hipped roof: four shaded slopes with tile courses, the lit side toward the viewer's right.
const course=[22,44,66].map(k=>`M${k} ${k*1.08}H${200-k}M${k} ${140-k*1.08}H${200-k}`).join('')
const roof=svg(200,140,`<g stroke="#54301f" stroke-width="5" stroke-linejoin="round"><path d="M0 0H200L136 70H64Z" fill="#a5563c"/><path d="M0 140H200L136 70H64Z" fill="#c97a58"/><path d="M0 0L64 70L0 140Z" fill="#8a4530"/><path d="M200 0L136 70L200 140Z" fill="#b5654a"/></g><path d="${course}" stroke="#54301f" stroke-width="2.5" opacity=".55"/>`)
await render('war-table',`<div class="stage"><div class="tb"><div style="position:absolute;inset:0;overflow:hidden">${ground}</div>
${unit(90,90,6,2,'HCa','l',3)}${unit(480,60,5,3,'RI','l')}${unit(860,40,7,3,'Sp','l')}${unit(1310,60,5,3,'HI','l',-2)}${unit(1690,80,6,2,'HCa','l',-5)}
${hill(1950,430,180)}${wood(235,590,150,[[-.45,.05,.34],[.1,-.35,.3],[.5,.1,.36],[-.05,.35,.32]])}
${wood(1640,350,90,[[-.35,0,.42],[.4,.1,.46]])}${box(1700,600,200,140,70,roof,'#d8bda6',8)}
${unit(70,800,5,3,'HCa','d',6)}${unit(395,700,4,2,'Ar','d',-3)}${unit(1830,790,5,3,'RI','d',-6)}${unit(1610,850,4,2,'Sp','d',3)}
${die(385,860,58,six,24)}${die(470,900,58,five,-16)}</div></div>
<div class="top"></div><h1>Old World Marshal</h1>
<svg width="${W}" height="${H}" style="position:absolute;inset:0;z-index:3">${crest(1112,22,176)}</svg>
${phone('list',{x:636,y:590,w:336,t:'perspective(2400px) rotateY(24deg) rotateX(4deg)',z:5,depth:34})}
${phone('prince',{x:990,y:470,w:420,t:'perspective(2400px) rotateX(4deg)',z:6,depth:20})}
${phone('combat',{x:1428,y:590,w:336,t:'perspective(2400px) rotateY(-24deg) rotateX(4deg)',z:5,depth:34})}
<div class="vig"></div>${grain}`,
`body{background:radial-gradient(1500px 800px at 50% 42%,#8c1d18,#3c1410 55%,${C.night} 90%)}.stage{position:absolute;inset:0;perspective:1700px;perspective-origin:50% 0}
.tb,.d3,.d3 i{transform-style:preserve-3d}.d3,.d3 i{position:absolute;display:block}.tb{position:absolute;left:${(W-TW)/2}px;top:236px;width:${TW}px;height:${TH}px;transform:rotateX(54deg);box-shadow:0 0 0 26px #4a3320,0 0 0 32px #1a120b,0 0 160px 60px #000}
.top{position:absolute;inset:0;background:linear-gradient(#12100e 0,#12100eb0 20%,#12100e00 33%)}.vig{position:absolute;inset:0;z-index:20;background:radial-gradient(1500px 900px at 50% 55%,#0000 60%,#000a)}
h1{position:absolute;top:196px;width:100%;text-align:center;font:400 168px/1 FellSC;z-index:4;text-shadow:0 6px 30px #000a}`)
