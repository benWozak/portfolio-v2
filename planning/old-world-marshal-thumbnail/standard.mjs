// "The standard": the app's banner over a woodcut battle line, with its screens fanned behind.
import {C,W,H,phone,scene,crest,grain,render} from './lib.mjs'
const fan=(img,x,y,rz,ry,z,w=400)=>phone(img,{x,y,w,z,depth:28,t:`perspective(2800px) rotateY(${ry}deg) rotateZ(${rz}deg)`})
await render('standard',`${scene({sun:{x:1200,y:565,r:432}})}
${fan('list',150,240,-15,14,2)}${fan('prince',510,130,-7,12,3)}
${fan('strategy',1850,240,15,-14,2)}${fan('combat',1490,130,7,-12,3)}
<svg width="${W}" height="${H}" style="position:absolute;inset:0;z-index:6;filter:drop-shadow(0 18px 22px #0007)">${crest(820,40,760)}</svg>
<div style="position:absolute;inset:auto 0 0;height:560px;z-index:7;background:linear-gradient(#12100e00,#12100ee6 40%,#12100e 66%)"></div><h1>Old World Marshal</h1><p>List builder &amp; battle companion</p>${grain}`,
`h1{position:absolute;bottom:124px;width:100%;text-align:center;font:400 168px/1 FellSC;z-index:8}p{position:absolute;bottom:64px;width:100%;text-align:center;font:400 50px/1 Fell;color:${C.bone};z-index:8}`)
