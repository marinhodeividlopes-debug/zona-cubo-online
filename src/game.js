import { fetchSession, rpc, goLogin, getToken } from './supabase.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { Sala } from './room.js';
import { esc as escapeHtml, avatarStyle, initials, copyText } from './ui.js';
import { installRotationGate, lockLandscape, setupFullscreenButton } from './rotacao.js';
import { createSoldier } from './soldado.js';

installRotationGate({ autoLock: true });

const T=THREE,R=Math.random,$=id=>document.getElementById(id);
setupFullscreenButton($('game-fs'));
const touch='ontouchstart' in window||navigator.maxTouchPoints>0;
if(touch)document.body.classList.add('t');
$('oh').textContent=touch?'Esquerda: andar. Direita: olhar. Botão laranja: atirar. Pular, agachar e correr nos botões.':'WASD: andar. Mouse: olhar e atirar. R: recarregar. Espaço: pular. C: agachar. Shift: correr.';

const scene=new T.Scene();scene.background=new T.Color(0x9ed4e7);scene.fog=new T.Fog(0x9ed4e7,28,75);
const cam=new T.PerspectiveCamera(75,innerWidth/innerHeight,.1,100);cam.rotation.order='YXZ';scene.add(cam);
const rd=new T.WebGLRenderer({antialias:true});rd.setPixelRatio(Math.min(devicePixelRatio,2));rd.setSize(innerWidth,innerHeight);document.body.prepend(rd.domElement);rd.domElement.style.background='#000';
const isPortrait=()=>innerHeight>innerWidth;
function layout(){const w=innerWidth,h=innerHeight;
  const l=(innerWidth-w)/2,t=(innerHeight-h)/2,c=rd.domElement,hs=$('hud').style;
  rd.setSize(w,h);c.style.left=l+'px';c.style.top=t+'px';hs.left=l+'px';hs.top=t+'px';hs.width=w+'px';hs.height=h+'px';
  cam.aspect=w/h;cam.updateProjectionMatrix();if(isPortrait())fire=false}
addEventListener('resize',layout);addEventListener('orientationchange',()=>setTimeout(layout,200));
scene.add(new T.HemisphereLight(0xfff0d8,0x3a4a5a,1));
const sun=new T.DirectionalLight(0xffffff,.6);sun.position.set(10,20,5);scene.add(sun);

const A=36,mat=c=>new T.MeshLambertMaterial({color:c});
function patternTexture(base,accent,kind){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,128,128);
  if(kind==='ground'){x.strokeStyle=accent;x.globalAlpha=.28;x.lineWidth=2;for(let i=0;i<=128;i+=16){x.beginPath();x.moveTo(i,0);x.lineTo(i,128);x.stroke();x.beginPath();x.moveTo(0,i);x.lineTo(128,i);x.stroke()}for(let i=0;i<70;i++){x.fillStyle=i%2?'#ffffff18':'#00000018';x.fillRect(Math.random()*128,Math.random()*128,2,2)}}
  else if(kind==='wall'){x.strokeStyle=accent;x.globalAlpha=.35;x.lineWidth=3;for(let y=10;y<128;y+=24){x.beginPath();x.moveTo(0,y);x.lineTo(128,y);x.stroke()}for(let y=0;y<128;y+=48){for(let xx=(y/24%2)*28;xx<128;xx+=56){x.beginPath();x.moveTo(xx,y);x.lineTo(xx,y+24);x.stroke()}}}
  else{x.strokeStyle=accent;x.globalAlpha=.45;x.lineWidth=3;for(let y=12;y<128;y+=20){x.beginPath();x.moveTo(0,y);x.lineTo(128,y);x.stroke()}}
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(kind==='ground'?14:2,kind==='ground'?14:2);return t}
const groundTex=patternTexture('#b8aa91','#6e7775','ground'),wallTex=patternTexture('#817d76','#3d464a','wall'),containerTex=patternTexture('#287aa3','#b5d1d7','container');
const groundMat=new T.MeshLambertMaterial({color:0xb8aa91,map:groundTex});
const ground=new T.Mesh(new T.PlaneGeometry(A*2,A*2),groundMat);ground.rotation.x=-Math.PI/2;scene.add(ground);
const obs=[];
function block(w,h,d,col,x,y,z,solid=true,kind=''){
  const material=kind==='wall'?new T.MeshLambertMaterial({color:col,map:wallTex}):kind==='container'?new T.MeshLambertMaterial({color:col,map:containerTex}):mat(col);
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);scene.add(m);
  if(solid){m.userData.r=Math.max(w,d)*.52;obs.push(m)}return m;
}
function road(w,d,x,z){const m=block(w,.025,d,0x687176,x,.02,z,false);return m}
function building(w,d,h,x,z,col){
  block(w,h,d,col,x,h/2,z,true,'wall');
  block(w+.12,.16,d+.12,0x505b61,x,h+.08,z,false);
  for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){
    if(Math.abs(ix)+Math.abs(iz)!==1)continue;
    const ww=Math.min(1.8,w/4),dd=Math.min(1.8,d/4);
    if(Math.abs(ix)>0)block(.04,.5,dd,0x23343b,x+ix*(w/2+.03),h*.54,z+iz*(d/4),false);
    else block(ww,.5,.04,0x23343b,x+ix*(w/4),h*.54,z+iz*(d/2+.03),false);
  }
}
function container(x,z,col,rot=0){const g=new T.Group();g.position.set(x,1.25,z);g.rotation.y=rot;const m=new T.Mesh(new T.BoxGeometry(2.6,2.5,7),new T.MeshLambertMaterial({color:col,map:containerTex}));m.position.set(0,0,0);g.add(m);g.userData.r=3.7;obs.push(g);scene.add(g)}
// Ruas, casas, galpão, muros e contêineres: cidade industrial low-poly.
road(72,8,0,-18);road(72,8,0,18);road(8,72,-18,0);road(8,72,18,0);
building(12,12,6,-28,-27,0xa89b8d);building(11,10,8,27,-26,0xc7c0b3);
building(12,11,7,-27,27,0xbcb4a8);building(10,13,9,27,27,0xd0c9bd);
building(13,9,5,-1,-30,0x9f9287);building(11,10,7,2,29,0xb2aaa0);
block(8,2,1.1,0x7b8584,-6,1,-11);block(8,2,1.1,0x7b8584,6,1,-11);block(1.1,3,9,0x7b8584,-10,1.5,0);block(1.1,3,7,0x7b8584,10,1.5,0);
container(-25,-8,0x287aa3,Math.PI/2);container(25,8,0xd34c32,Math.PI/2);container(-5,24,0x287aa3);container(6,-24,0xd34c32);
[[ -25,2,0xd09d3c],[25,-3,0xd09d3c],[ -4,-4,0xc58c35],[5,5,0xc58c35],[20,-17,0xc58c35]].forEach(([x,z,c])=>{for(let i=0;i<3;i++)block(.7,.7,.7,c,x+(i%2)*.75,.35+i*.65,z+(i%2)*.2)});
// limites invisíveis/visíveis da área jogável
// As bordas são visuais; o limite jogável já é aplicado em move().
// Deixá-las fora da lista de colisão evita que uma parede longa seja tratada
// como um círculo gigante e prenda o jogador no centro da arena.
[[0,-A,A*2,1],[0,A,A*2,1],[-A,0,1,A*2],[A,0,1,A*2]].forEach(([x,z,w,d])=>block(w,5,d,0x35434a,x,2.5,z,false));

const WP=[
 {n:'Fuzil',mag:30,rate:.13,rl:1.1,body:20,head:45,cone:.06,len:.55},
 {n:'Pistola',mag:12,rate:.24,rl:.9,body:28,head:60,cone:.07,len:.3},
 {n:'Submetralhadora',mag:40,rate:.08,rl:1.3,body:13,head:30,cone:.06,len:.4},
 {n:'Escopeta',mag:6,rate:.75,rl:1.8,body:70,head:110,cone:.11,len:.6}];
const COL=[0xe4572e,0xf9c80e,0x2ec4b6,0x3f7ca8,0x7b2cbf,0xe91e8c,0x2d3a46,0xf2f2f2,0x6bbf59,0x8c5e3c],
 SKIN=[0xffe0bd,0xf1c27d,0xc68642,0x8d5524,0x5c3a21,0x7fd1b9],
 HAT=['Nenhum','Boné','Chapéu','Capacete','Gorro','Coroa'],SHOE=['Tênis','Bota'],EXT=['Nenhum','Óculos','Mochila'];
let chr={team:0,skin:0,shirt:3,pants:6,shoeT:0,shoeC:7,hatT:1,hatC:0,exT:0,exC:6,gunT:0,gunC:6};
try{Object.assign(chr,JSON.parse(localStorage.getItem('zc_chr')||'{}'))}catch(e){}
if(!WP[chr.gunT])chr.gunT=0;
let W=WP[chr.gunT];
function buildGun(t,c){const L=WP[t].len,g=new T.Group(),dk=mat(0x222a30),add=(w,h,d,m,x,y,z)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o)};
  add(.11,.14,L,mat(c),0,0,0);add(.05,.05,L*.5,dk,0,.02,-L*.7);add(.08,.18,.1,dk,0,-.14,L*.28);
  if(t==0||t==2)add(.07,.2,.09,dk,0,-.15,-.02);
  if(t==0||t==3)add(.09,.12,.3,mat(c),0,-.02,L/2+.15);
  if(t==3)add(.13,.08,.22,dk,0,-.08,-L*.25);
  return g}
let gun,fl;
function setGun(){if(gun)cam.remove(gun);const L=W.len,sk=mat(SKIN[chr.skin]),sl=mat(COL[chr.shirt]);gun=buildGun(chr.gunT,COL[chr.gunC]);
  const add=(w,h,d,m,x,y,z,rx,ry)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.set(rx||0,ry||0,0);gun.add(o)};
  add(.1,.1,.13,sk,0,-.17,L*.28);add(.11,.11,.55,sl,.02,-.25,L*.28+.38,.3);
  add(.1,.1,.14,sk,-.04,-.08,-L*.28);add(.11,.11,.7,sl,-.12,-.22,-L*.28+.4,.25,-.25);
  gun.position.set(.28,-.26,-.75);cam.add(gun);
  fl=new T.Mesh(new T.BoxGeometry(.13,.13,.13),new T.MeshBasicMaterial({color:0xffe066}));fl.position.set(0,.02,-L*.95-.08);fl.visible=false;gun.add(fl)}
setGun();

function move(p,dx,dz,rad=.5){p.x=Math.max(-A+1,Math.min(A-1,p.x+dx));p.z=Math.max(-A+1,Math.min(A-1,p.z+dz));
  for(const o of obs){const a=p.x-o.position.x,b=p.z-o.position.z,d=Math.hypot(a,b),m=o.userData.r+rad;if(d<m&&d>0){p.x=o.position.x+a/d*m;p.z=o.position.z+b/d*m}}}

const enemies=[];
function spawn(boss){const g=new T.Group(),c=boss?0x8b0000:[0xe4572e,0x7b2cbf,0xf9c80e,0x2ec4b6][Math.floor(R()*4)];
  const b=new T.Mesh(new T.BoxGeometry(.9,1.1,.5),mat(c));b.position.y=1.25;
  const h=new T.Mesh(new T.BoxGeometry(.5,.5,.5),mat(0xffe0bd));h.position.y=2.1;
  [-.22,.22].forEach(x=>{const l=new T.Mesh(new T.BoxGeometry(.3,.7,.3),mat(0x333b44));l.position.set(x,.35,0);g.add(l)});
  g.add(b,h);const mx=(120+(wave-1)*12)*(boss?8:1),bg=new T.Mesh(new T.PlaneGeometry(1,.1),new T.MeshBasicMaterial({color:0})),fg=new T.Mesh(new T.PlaneGeometry(1,.1),new T.MeshBasicMaterial({color:0xff3b30}));
  bg.position.y=fg.position.y=2.65;fg.position.z=.01;g.add(bg,fg);
  g.userData={hp:mx,mx,boss,fg,cd:1+R()*2,ph:R()*6,sg:R()<.5?1:-1};
  let x,z;do{const a=R()*6.28;x=Math.cos(a)*(A-4);z=Math.sin(a)*(A-4)}while(Math.hypot(x-P.x,z-P.z)<18);
  if(boss)g.scale.setScalar(2);g.position.set(x,0,z);scene.add(g);enemies.push(g)}

const P=cam.position;P.set(0,1.7,0);
let mode='surv',inGame=false,timeLeft=120,zp=0,zoneT=30,upChoice=false,upDone=false,dmgM=1,rlM=1,rateM=1,spdM=1,sprint=false,crouch=false,wantJump=false,jy=0,vy=0,eye=1.7,yaw=0,pitch=0,recoilPitch=0,recoilYaw=0,moveVx=0,moveVz=0,hp=100,ammo=W.mag,reloading=0,score=0,wave=0,fire=false,cool=0,running=false,dead=false,spawnT=1,time=0,playerAnim='parado',ffaInvuln=0;
const keys={},joy={x:0,y:0},ray=new T.Raycaster(),fwd=new T.Vector3();

function visible(from,dir,d){ray.set(from,dir);ray.far=d;return ray.intersectObjects(obs).length===0}
function target(cone){cam.getWorldDirection(fwd);let best=null,ba=cone;
  for(const e of enemies)for(const [y,head] of [[1.3,0],[2.1,1]]){
    const v=new T.Vector3(e.position.x,y*e.scale.y,e.position.z).sub(P),d=v.length();v.normalize();
    const ang=v.angleTo(fwd);if(ang<ba&&visible(P,v,d)){ba=ang;best={e,head,v}}}
  return best}
function targetPeer(cone){cam.getWorldDirection(fwd);let best=null,ba=cone;
  for(const [id,o] of ONL.peers){const v=new T.Vector3(o.g.position.x,P.y,o.g.position.z).sub(P),d=v.length();if(d<1||d>60)continue;v.normalize();const ang=v.angleTo(fwd);if(ang<ba&&visible(P,v,d)){ba=ang;best={id,o,v,head:Math.abs(P.y-o.g.position.y-2.1)<.55}}}
  return best}
function reload(){if(!reloading&&ammo<W.mag)reloading=W.rl*rlM}
function shoot(){if(ammo<=0){reload();return}ammo--;fl.visible=true;setTimeout(()=>fl.visible=false,50);recoilPitch+=.008;recoilYaw+=(Math.random()-.5)*.002;
  if(mode==='ffa'&&ONL.sala){const p=targetPeer(.12);if(p){ONL.sala.send('acerto',{target:p.id,attacker:ONL.me.id,dmg:(p.head?W.head:W.body)*dmgM,head:p.head});$('hm').style.opacity=1;setTimeout(()=>$('hm').style.opacity=0,120)}if(ammo===0)reload();return}
  const t=target(cfg.aa?W.cone:W.cone*.2);
  if(t){const u=t.e.userData;u.hp-=(t.head?W.head:W.body)*dmgM;const q=Math.max(u.hp/u.mx,.001);u.fg.scale.x=q;u.fg.position.x=-(1-q)/2;$('hm').style.opacity=1;setTimeout(()=>$('hm').style.opacity=0,120);
    if(u.hp<=0){scene.remove(t.e);enemies.splice(enemies.indexOf(t.e),1);score+=(t.head?15:10)+(u.boss?100:0);if(mode==='time'&&t.head)timeLeft+=3}}
  if(ammo===0)reload()}
function hurt(n){if(mode==='ffa'){if(ffaInvuln>0)return;hp-=n;$('dm').style.opacity=.8;setTimeout(()=>$('dm').style.opacity=0,90);if(hp<=0){hp=0;const killer=arguments[1]||null;ONL.sala?.send('kill',{killer,victim:ONL.me?.id});respawnFfa()}return}hp-=n;$('dm').style.opacity=.8;setTimeout(()=>$('dm').style.opacity=0,90);
  if(hp<=0){hp=0;endGame('Fim de jogo')}}
function respawnFfa(){hp=100;ffaInvuln=2;const a=R()*Math.PI*2,rr=8+R()*10;P.set(Math.cos(a)*rr,1.7,Math.sin(a)*rr);toastMsg('Você foi eliminado. Ressurgindo...')}
function receiveKill(p){if(!p)return;if(p.killer===ONL.me?.id){score++;toastMsg('Eliminação +1')}const victim=ONL.peers.get(p.victim);if(victim)victim.score=0;if(p.victim===ONL.me?.id)respawnFfa()}
function show(t,s,b){$('ot').textContent=t;$('os').textContent=s;$('go').textContent=b;$('ov').style.display='flex'}
function reset(){enemies.forEach(e=>scene.remove(e));enemies.length=0;moveVx=moveVz=0;recoilPitch=recoilYaw=0;hp=100;ammo=W.mag;reloading=0;score=0;wave=mode==='surv'?0:1;spawnT=1;timeLeft=mode==='ffa'?300:120;zp=0;zoneT=30;ffaInvuln=0;upChoice=upDone=false;dmgM=rlM=rateM=spdM=1;$('up').style.display='none';zoneG.visible=mode==='zone';moveZone();P.set(0,1.7,0);yaw=0;pitch=0;dead=false;sprint=crouch=false;jy=vy=0;eye=1.7;sync()}

$('go').onclick=()=>{if(touch)lockLandscape();
  $('rm').style.display='none';startGame()};
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&running&&!touch){running=false;fire=false;show('Pausado','','Continuar')}});
addEventListener('keydown',e=>{keys[e.code]=1;if(e.code==='KeyR')reload();if(e.code==='Space'){wantJump=true;e.preventDefault()}if(e.code==='KeyC'&&!e.repeat)toggleCrouch();if(upChoice&&/^Digit[1-3]$/.test(e.code))pickUp(+e.code[5]-1)});addEventListener('keyup',e=>keys[e.code]=0);
addEventListener('mousemove',e=>{if(document.pointerLockElement){yaw-=e.movementX*.0022*cfg.se;pitch-=e.movementY*.0022*cfg.se;pitch=Math.max(-1.3,Math.min(1.3,pitch))}});
addEventListener('mousedown',e=>{if(document.pointerLockElement)fire=true;else if(running&&!touch)try{rd.domElement.requestPointerLock()}catch(x){}});addEventListener('mouseup',()=>fire=false);

// Único joystick analógico touch. A base fixa controla 360 graus e o botão
// central retorna ao centro sempre que o dedo é solto.
let jid=null,lid=null,ll=[0,0];const L=$('L'),stick=$('stick'),JR=48;
function joyMove(x,y){const r=L.getBoundingClientRect();let dx=x-(r.left+r.width/2),dy=y-(r.top+r.height/2),l=Math.hypot(dx,dy);if(l>JR){dx*=JR/l;dy*=JR/l;l=JR}const raw=l/JR,dead=.12;if(raw<=dead){joy.x=joy.y=0;dx=dy=0}else{const scaled=Math.pow((raw-dead)/(1-dead),1.08);joy.x=dx/l*scaled;joy.y=dy/l*scaled}stick.style.transform=`translate(${dx}px,${dy}px)`}
function joyStart(x,y,id){jid=id;joyMove(x,y)}
function joyEnd(){jid=null;joy.x=joy.y=0;stick.style.transform='translate(0,0)'}
L.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;e.preventDefault();joyStart(e.clientX,e.clientY,e.pointerId);try{L.setPointerCapture(e.pointerId)}catch{}});
L.addEventListener('pointermove',e=>{if(e.pointerId===jid){e.preventDefault();joyMove(e.clientX,e.clientY)}});
L.addEventListener('pointerup',e=>{if(e.pointerId===jid)joyEnd()});L.addEventListener('pointercancel',e=>{if(e.pointerId===jid)joyEnd()});
L.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];joyStart(t.clientX,t.clientY,t.identifier)},{passive:false});
L.addEventListener('touchmove',e=>{e.preventDefault();const t=[...e.touches].find(x=>x.identifier===jid);if(t)joyMove(t.clientX,t.clientY)},{passive:false});
L.addEventListener('touchend',e=>{if([...e.changedTouches].some(t=>t.identifier===jid))joyEnd()},{passive:false});
L.addEventListener('touchcancel',joyEnd,{passive:false});
$('Rz').addEventListener('pointerdown',e=>{lid=e.pointerId;ll=[e.clientX,e.clientY];$('Rz').setPointerCapture(lid)});
$('Rz').addEventListener('pointermove',e=>{if(e.pointerId!==lid)return;yaw-=(e.clientX-ll[0])*.006*cfg.se;pitch-=(e.clientY-ll[1])*.006*cfg.se;pitch=Math.max(-1.3,Math.min(1.3,pitch));ll=[e.clientX,e.clientY]});
const lend=e=>{if(e.pointerId===lid)lid=null};$('Rz').addEventListener('pointerup',lend);$('Rz').addEventListener('pointercancel',lend);
// configuração do HUD
let cfg={bs:1,bo:.85,se:1,cx:true,aa:true,pos:{}},editing=false;
try{Object.assign(cfg,JSON.parse(localStorage.getItem('zc_cfg')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('zc_cfg',JSON.stringify(cfg))}catch(e){}};
const BT=['F','B','J','C','S','G'];
function applyCfg(){const st=document.documentElement.style;st.setProperty('--bs',cfg.bs);st.setProperty('--bo',cfg.bo);$('cx').style.display=cfg.cx?'block':'none';
  BT.forEach(id=>{const p=cfg.pos[id],e=$(id);
    if(p){e.style.left=Math.max(0,Math.min(p[0]*innerWidth,innerWidth-e.offsetWidth))+'px';e.style.top=Math.max(0,Math.min(p[1]*innerHeight,innerHeight-e.offsetHeight))+'px';e.style.right=e.style.bottom='auto'}
    else e.style.left=e.style.top=e.style.right=e.style.bottom=''})}
function sync(){$('C').classList.toggle('on',crouch);$('S').classList.toggle('on',sprint)}
function toggleCrouch(){crouch=!crouch;if(crouch)sprint=false;sync()}
function toggleSprint(){sprint=!sprint;if(sprint)crouch=false;sync()}
function pause(){if(!running)return;running=false;fire=false;show('Pausado','','Continuar')}
const act={F:d=>fire=d,B:d=>{if(d)reload()},J:d=>{if(d)wantJump=true},C:d=>{if(d)toggleCrouch()},S:d=>{if(d)toggleSprint()},G:d=>{if(d)pause()}};
BT.forEach(id=>{const e=$(id);let dr=null;
  e.addEventListener('pointerdown',ev=>{if(editing){const r=e.getBoundingClientRect();dr=[ev.clientX-r.left,ev.clientY-r.top];e.setPointerCapture(ev.pointerId)}else act[id](true)});
  e.addEventListener('pointermove',ev=>{if(!editing||!dr)return;e.style.left=Math.max(0,Math.min(innerWidth-e.offsetWidth,ev.clientX-dr[0]))+'px';e.style.top=Math.max(0,Math.min(innerHeight-e.offsetHeight,ev.clientY-dr[1]))+'px';e.style.right=e.style.bottom='auto'});
  const up=()=>{if(editing){if(dr){const r=e.getBoundingClientRect();cfg.pos[id]=[r.left/innerWidth,r.top/innerHeight];save();dr=null}}else if(id==='F')fire=false};
  ['pointerup','pointercancel','pointerleave'].forEach(n=>e.addEventListener(n,n==='pointerleave'&&id!=='F'?()=>{}:up))});
function openCfg(){$('c_bs').value=cfg.bs;$('c_bo').value=cfg.bo;$('c_se').value=cfg.se;$('c_cx').checked=cfg.cx;$('c_aa').checked=cfg.aa;$('c_ed').style.display=touch?'block':'none';$('cfg').style.display='flex'}
function setEdit(v){editing=v;document.body.classList.toggle('edit',v);$('eb').style.display=v?'flex':'none';$('ov').style.display=v?'none':'flex';if(v)$('cfg').style.display='none'}
$('cb').onclick=openCfg;$('c_ok').onclick=()=>$('cfg').style.display='none';$('c_ed').onclick=()=>setEdit(true);
$('e_ok').onclick=()=>{setEdit(false);openCfg()};
$('c_rs').onclick=()=>{Object.assign(cfg,{bs:1,bo:.85,se:1,cx:true,aa:true,pos:{}});save();applyCfg();openCfg()};
[['c_bs','bs'],['c_bo','bo'],['c_se','se']].forEach(([i,k])=>$(i).oninput=e=>{cfg[k]=+e.target.value;save();applyCfg()});
[['c_cx','cx'],['c_aa','aa']].forEach(([i,k])=>$(i).onchange=e=>{cfg[k]=e.target.checked;save();applyCfg()});
addEventListener('resize',applyCfg);


function update(dt){time+=dt;
  let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joy.y,r=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+joy.x;
  const l=Math.hypot(f,r);if(l>1){f/=l;r/=l}
  playerAnim=(jy>0||vy>0||wantJump)?'pular':crouch?'agachar':fire?'atirar':l>.1?((sprint||keys.ShiftLeft||keys.ShiftRight)?'correr':'andar'):'parado';
  const sy=Math.sin(yaw),cy=Math.cos(yaw),run=(sprint||keys.ShiftLeft||keys.ShiftRight)&&f>.3&&!crouch,spd=(crouch?3.2:run?10:6.2)*spdM;
  if(l<.1&&sprint){sprint=false;sync()}
  // Deadzone radial e aceleração frame-rate independente: o joystick não deriva
  // e o soldado não para bruscamente ao soltar o dedo.
  const moveDt=Math.min(.05,Math.max(dt,1/120)),wantX=(-sy*f+cy*r)*spd,wantZ=(-cy*f-sy*r)*spd,blend=1-Math.exp(-14*dt);
  moveVx+=(wantX-moveVx)*blend;moveVz+=(wantZ-moveVz)*blend;
  move(P,moveVx*moveDt,moveVz*moveDt);
  if(wantJump&&jy===0&&vy===0){vy=6.5;if(crouch){crouch=false;sync()}}wantJump=false;
  if(jy>0||vy>0){vy-=18*dt;jy+=vy*dt;if(jy<=0){jy=0;vy=0}}
  eye+=((crouch?1.05:1.7)-eye)*Math.min(1,12*dt);P.y=eye+jy;
  const fv=run?82:75;if(Math.abs(cam.fov-fv)>.1){cam.fov+=(fv-cam.fov)*Math.min(1,8*dt);cam.updateProjectionMatrix()}
  // ajuda de mira leve: puxa a câmera devagar na direção do inimigo mais próximo da mira
  if(fire&&cfg.aa){const t=target(.14);if(t){const ty=Math.atan2(-t.v.x,-t.v.z),tp=Math.asin(t.v.y),k=Math.min(1,4*dt);
    yaw+=Math.atan2(Math.sin(ty-yaw),Math.cos(ty-yaw))*k;pitch+=(tp-pitch)*k}}
  recoilPitch*=Math.exp(-12*dt);recoilYaw*=Math.exp(-16*dt);
  cam.rotation.set(pitch+recoilPitch,yaw+recoilYaw,0);
  cool-=dt;if(reloading>0){reloading-=dt;if(reloading<=0){reloading=0;ammo=W.mag}}
  if(fire&&cool<=0&&!reloading){shoot();cool=W.rate*rateM}
  for(const e of enemies){const u=e.userData,dx=P.x-e.position.x,dz=P.z-e.position.z,d=Math.hypot(dx,dz),sp=(2.2+wave*.15)*(u.boss?.6:1);
    e.rotation.y=Math.atan2(dx,dz);
    if(d>9)move(e.position,dx/d*sp*dt,dz/d*sp*dt);else move(e.position,-dz/d*u.sg*sp*.6*dt,dx/d*u.sg*sp*.6*dt);
    e.position.y=Math.abs(Math.sin(time*6+u.ph))*.12;
    u.cd-=dt;if(u.cd<=0&&d<32){u.cd=1.4+R()*1.6;if(R()<(crouch?.35:.55)){const v=new T.Vector3(e.position.x,1.6,e.position.z).sub(P);if(visible(P,v.clone().normalize(),v.length()))hurt(u.boss?15:7)}}}
  ffaInvuln=Math.max(0,ffaInvuln-dt);
  if(mode==='ffa'){timeLeft-=dt;if(timeLeft<=0){if(ONL.sala?.send('fim',{winner:ONL.me?.id,score:Math.round(score)}),!ONL.sala||ONL.isHost)finishFfa();return}}
  else if(mode==='time'){timeLeft-=dt;if(timeLeft<=0){endGame('Tempo esgotado');return}keepEnemies(7,dt)}
  else if(mode==='zone'){zoneT-=dt;if(zoneT<=0){moveZone();zoneT=30}
    const zx=zoneG.position.x,zz=zoneG.position.z,inZ=Math.hypot(P.x-zx,P.z-zz)<ZR,cont=enemies.some(e=>Math.hypot(e.position.x-zx,e.position.z-zz)<ZR);
    zm.forEach(m=>m.color.setHex(inZ?(cont?0xff3b30:0x5be3b0):0xffffff));
    if(inZ&&!cont){zp+=dt*2;if(zp>=100){endGame('Vitória!');return}}
    keepEnemies(6,dt)}
  else if(!enemies.length&&!upChoice){
    if(wave>0&&!upDone){upDone=true;openUp()}
    else{spawnT-=dt;if(spawnT<=0){wave++;const boss=wave%5===0,n=Math.min(2+wave*2,14)>>(boss?1:0);for(let i=0;i<n;i++)spawn();if(boss)spawn(true);upDone=false;spawnT=2.5}}}
  if(ONL.sala){ONL.syncT-=dt;if(ONL.syncT<=0){ONL.syncT=.1;
    ONL.sala.send('pos',{id:ONL.me.id,team:chr.team,x:+P.x.toFixed(2),z:+P.z.toFixed(2),ry:+(yaw+Math.PI).toFixed(2),s:Math.round(score),hp:Math.ceil(hp),a:playerAnim})}}
  $('hp').style.width=hp+'%';$('hv').textContent=Math.ceil(hp);$('am').textContent=reloading?'Recarregando...':ammo+' / '+W.mag;$('wv').textContent=mode==='ffa'?'Tempo '+Math.floor(timeLeft/60)+':'+String(Math.max(0,Math.ceil(timeLeft)%60)).padStart(2,'0'):mode==='time'?'Tempo '+Math.max(0,Math.ceil(timeLeft))+'s':mode==='zone'?'Zona '+Math.floor(zp)+'/100':'Onda '+wave+(wave%5===0?' (CHEFE)':'');$('sc').textContent=mode==='ffa'?score+' kills':score+' pontos'+(mode==='zone'?'  |  zona muda em '+Math.ceil(zoneT)+'s':'');drawScoreboard()}

// personagem: 0 = contra-terrorista claro, 1 = terrorista tático escuro
function buildAvatar(c){const g=new T.Group(),B=(w,h,d,col,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(col));m.position.set(x,y,z);g.add(m);return m},
  C=(rt,rb,h,col,x,y,z,sg)=>{const m=new T.Mesh(new T.CylinderGeometry(rt,rb,h,sg),mat(col));m.position.set(x,y,z);g.add(m)};
  const terrorist=Number(c.team||0)===1;
  const sk=SKIN[c.skin],sh=terrorist?0x20242a:0xd2c8ac,pa=terrorist?0x675a3f:0x9a936f,so=terrorist?0x171a1f:0x39454b,hc=terrorist?0x17191d:0xd5c9aa;
  B(.9,1.1,.5,sh,0,1.25,0);B(.5,.5,.5,sk,0,2.1,0);
  B(.58,.18,.56,hc,0,2.42,0);B(.64,.08,.24,hc,0,2.32,.34);
  B(.08,.08,.04,terrorist?0xe2b076:0x20272d,-.12,2.14,.26);B(.08,.08,.04,terrorist?0xe2b076:0x20272d,.12,2.14,.26);
  if(terrorist){B(.62,.18,.56,0x25272a,0,1.92,.08);B(.7,.18,.1,0x77736a,0,1.72,.27);B(.66,.75,.18,0x12151a,0,1.3,-.28);}
  else {B(.72,.16,.58,0xd8cda9,0,1.42,-.28);B(.18,.48,.12,0x53616a,-.34,1.25,-.1);B(.18,.48,.12,0x53616a,.34,1.25,-.1);}
  B(.3,.55,.3,pa,-.22,.425,0);B(.3,.55,.3,pa,.22,.425,0);
  if(c.shoeT===0){B(.34,.2,.46,so,-.22,.1,.08);B(.34,.2,.46,so,.22,.1,.08)}else{B(.36,.4,.4,so,-.22,.2,.04);B(.36,.4,.4,so,.22,.2,.04)}
  B(.25,.8,.25,sh,-.58,1.25,0);B(.22,.2,.22,sk,-.58,.8,0);
  const ra=B(.25,.7,.25,sh,.58,1.3,.3);ra.rotation.x=-1.45;B(.22,.2,.22,sk,.58,1.32,.72);
  const gn=buildGun(c.gunT,terrorist?0x6c482c:0x777b7d);gn.rotation.y=Math.PI;gn.position.set(.58,1.38,.85);g.add(gn);
  if(terrorist){B(.12,.55,.12,0x8d764d,-.5,1.22,-.1);B(.12,.55,.12,0x8d764d,-.3,1.22,-.1);B(.12,.55,.12,0x8d764d,.3,1.22,-.1);}
  else {B(.18,.65,.16,0xb9b18f,-.5,1.22,-.1);B(.18,.65,.16,0xb9b18f,.5,1.22,-.1);}
  return g}
let pv,pvS,pvC,pvG,pvOpen=false;
function initPv(){pv=new T.WebGLRenderer({antialias:true,alpha:true});pv.setPixelRatio(Math.min(devicePixelRatio,2));$('pvw').append(pv.domElement);
  pvS=new T.Scene();pvS.add(new T.HemisphereLight(0xffffff,0x556677,1.1));const d=new T.DirectionalLight(0xffffff,.7);d.position.set(3,5,4);pvS.add(d);
  pvC=new T.PerspectiveCamera(35,1,.1,50);pvC.position.set(0,1.45,6.2);pvC.lookAt(0,1.35,0);pvG=new T.Group();pvS.add(pvG)}
function sizePv(){const w=$('pvw').clientWidth,h=$('pvw').clientHeight;if(w&&h){pv.setSize(w,h);pvC.aspect=w/h;pvC.updateProjectionMatrix()}}
function rebuildAvatar(){while(pvG.children.length)pvG.remove(pvG.children[0]);const a=buildAvatar(chr);a.position.y=-.1;pvG.add(a)}
const TABS=[{n:'Equipe',team:true},{n:'Pele',col:'skin',pal:SKIN},{n:'Camisa',col:'shirt'},{n:'Calça',col:'pants'},{n:'Sapatos',ty:'shoeT',list:SHOE,col:'shoeC'},
 {n:'Cabeça',ty:'hatT',list:HAT,col:'hatC'},{n:'Extras',ty:'exT',list:EXT,col:'exC'},{n:'Arma',ty:'gunT',list:WP.map(w=>w.n),col:'gunC',gun:1}];
let tab=0;
const mk=(c,t)=>{const d=document.createElement('div');d.className=c;if(t!=null)d.textContent=t;return d};
function drawTabs(){const t=$('tabs');t.innerHTML='';TABS.forEach((x,i)=>{const d=mk('tb'+(i===tab?' on':''),x.n);d.onclick=()=>{tab=i;drawTabs();drawOpts()};t.append(d)})}
function drawOpts(){const x=TABS[tab],o=$('opts');o.innerHTML='';
  if(x.team){const r=mk('row'),s=document.createElement('small');s.textContent='Escolha seu lado';r.append(s);[['Contra-terrorista',0],['Terrorista',1]].forEach(([n,v])=>{const d=mk('chip'+(chr.team===v?' on':''),n);d.onclick=()=>pick('team',v);r.append(d)});o.append(r);return}
  if(x.ty){const r=mk('row'),s=document.createElement('small');s.textContent='Estilo';r.append(s);x.list.forEach((n,i)=>{const d=mk('chip'+(chr[x.ty]===i?' on':''),n);d.onclick=()=>pick(x.ty,i);r.append(d)});o.append(r)}
  const r=mk('row'),s=document.createElement('small');s.textContent='Cor';r.append(s);
  (x.pal||COL).forEach((c,i)=>{const d=mk('sw'+(chr[x.col]===i?' on':''));d.style.background='#'+c.toString(16).padStart(6,'0');d.onclick=()=>pick(x.col,i);r.append(d)});o.append(r);
  if(x.gun){const p=mk('',W.mag+' balas, dano '+W.body+', cabeça '+W.head);p.style.cssText='font-size:12px;color:#9fb6c6';o.append(p)}}
function pick(k,v){const g=chr.gunT;chr[k]=v;try{localStorage.setItem('zc_chr',JSON.stringify(chr))}catch(e){}
  if(chr.gunT!==g){W=WP[chr.gunT];ammo=W.mag;reloading=0}setGun();rebuildAvatar();drawOpts()}
$('pb').onclick=()=>{$('chp').style.display='flex';if(!pv)initPv();sizePv();rebuildAvatar();drawTabs();drawOpts();pvOpen=true};
$('ch_ok').onclick=()=>{$('chp').style.display='none';pvOpen=false};
addEventListener('resize',()=>{if(pvOpen)sizePv()});

// modos, upgrades e salas
const ZR=5,zoneG=new T.Group(),zm=[new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.3,depthWrite:false}),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})];
const zd=new T.Mesh(new T.CircleGeometry(ZR,40),zm[0]),zr=new T.Mesh(new T.RingGeometry(ZR-.2,ZR,40),zm[1]);
zd.rotation.x=zr.rotation.x=-Math.PI/2;zd.position.y=.04;zr.position.y=.05;zoneG.add(zd,zr);zoneG.visible=false;scene.add(zoneG);
function moveZone(){zoneG.position.set((R()-.5)*(A*2-16),0,(R()-.5)*(A*2-16))}
function keepEnemies(n,dt){spawnT-=dt;if(enemies.length<n&&spawnT<=0){spawn();spawnT=.7}}
function endGame(t){running=false;dead=true;inGame=false;fire=false;document.exitPointerLock&&document.exitPointerLock();$('up').style.display='none';
  const m=mode==='time'?'Você fez '+score+' pontos.':mode==='zone'?'Zona: '+Math.floor(zp)+'/100, '+score+' pontos.':'Você chegou à onda '+wave+' com '+score+' pontos.';
  show(t,m,'Jogar de novo');submitScore()}
function startGame(){if(!inGame){reset();inGame=true}dead=false;running=true;$('ov').style.display='none';if(!touch)try{rd.domElement.requestPointerLock()}catch(e){}}
const UPS=[{n:'Curar tudo',f:()=>{hp=100}},{n:'Dano +20%',f:()=>{dmgM*=1.2}},{n:'Recarga mais rápida',f:()=>{rlM*=.75}},{n:'Cadência +15%',f:()=>{rateM*=.85}},{n:'Velocidade +10%',f:()=>{spdM*=1.1}}];
let upList=[];
function openUp(){hp=Math.min(100,hp+20);upList=UPS.slice().sort(()=>R()-.5).slice(0,3);const o=$('upo');o.innerHTML='';
  upList.forEach((u,i)=>{const d=mk('chip',(touch?'':(i+1)+'  ')+u.n);d.onclick=()=>pickUp(i);o.append(d)});
  $('upt').textContent=touch?'Escolha um upgrade':'Escolha um upgrade (teclas 1, 2 ou 3)';$('up').style.display='block';upChoice=true}
function pickUp(i){if(!upChoice)return;upList[i].f();$('up').style.display='none';upChoice=false;spawnT=1.5}
const MODES=[{id:'surv',n:'Sobrevivência',d:'Ondas infinitas. A cada 5 ondas vem um chefe, e entre as ondas você escolhe um upgrade.'},
 {id:'time',n:'Contra o relógio',d:'2 minutos para derrubar o máximo de inimigos. Tiro na cabeça dá +3 segundos.'},
 {id:'zone',n:'Capturar a zona',d:'Fique dentro da zona marcada para ganhar pontos e chegue a 100. Inimigos dentro da zona travam os pontos.'},
 {id:'ffa',n:'Todos contra todos',d:'5 minutos. Enfrente os outros jogadores e termine com o maior número de kills.'}];
const MAPS=[{id:'cidade',n:'Cidade industrial',d:'Casas, muros e contêineres.'},{id:'patio',n:'Pátio de contêineres',d:'A mesma área com clima e piso mais frios.'}];
let rmMap='cidade',activeMap='cidade';
try{rmMap=localStorage.getItem('zc_map')||'cidade'}catch(e){}
if(!MAPS.some(x=>x.id===rmMap))rmMap='cidade';
function applyMap(id){
  activeMap=MAPS.some(x=>x.id===id)?id:'cidade';
  const patio=activeMap==='patio';
  ground.material.color.setHex(patio?0x87979a:0xb8aa91);
  scene.background.setHex(patio?0x86bdd0:0x9ed4e7);scene.fog.color.setHex(patio?0x86bdd0:0x9ed4e7);
}
function setMode(id){mode=id;inGame=false;try{localStorage.setItem('zc_mode',id)}catch(e){}
  $('md').textContent=MODES.find(x=>x.id===id).d;$('go').textContent='Jogar sozinho';[...$('mdr').children].forEach((d,i)=>d.classList.toggle('on',MODES[i].id===id))}
MODES.forEach(m=>{const d=mk('chip',m.n);d.onclick=()=>setMode(m.id);$('mdr').append(d)});
try{mode=localStorage.getItem('zc_mode')||'surv'}catch(e){}
if(!MODES.some(m=>m.id===mode))mode='surv';
setMode(mode);

// ---------------------------------------------------------------- online
// A sessao vem do login (nome + senha). A sala usa Realtime Presence (quem esta
// na sala) e Broadcast (inicio da partida e posicoes dos jogadores).
const ONL={me:null,code:null,sala:null,room:null,isHost:false,presence:[],peers:new Map(),scoreSent:false,syncT:0,sbT:0};
let rmMode='surv';

function toastMsg(text){
  let el=$('zc_toast');
  if(!el){el=document.createElement('div');el.id='zc_toast';
    el.style.cssText='position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#14222b;border:1px solid #ffffff2e;color:#eaf2f7;padding:11px 18px;border-radius:12px;font:600 13.5px Inter,system-ui;z-index:60;box-shadow:0 18px 40px #000a;opacity:0;transition:opacity .2s';
    document.body.appendChild(el)}
  el.textContent=text;el.style.opacity='1';clearTimeout(toastMsg.t);
  toastMsg.t=setTimeout(()=>{el.style.opacity='0'},2400);
}

function hashInt(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function peerChr(id,team){const h=hashInt(id);return {team:team==null?h%2:team,skin:h%6,shirt:(h>>>3)%10,pants:(h>>>7)%10,shoeT:(h>>>11)%2,shoeC:(h>>>13)%10,hatT:(h>>>17)%6,hatC:(h>>>19)%10,exT:(h>>>23)%3,exC:(h>>>27)%10,gunT:(h>>>29)%4,gunC:(h>>>31)%10}}

function nameTag(text){
  const label=String(text||'Jogador').slice(0,14);
  const c=document.createElement('canvas');c.width=512;c.height=128;
  const x=c.getContext('2d');
  x.font='700 52px "Chakra Petch",system-ui,sans-serif';
  const w=Math.min(496,x.measureText(label).width+64),left=(512-w)/2,top=24,bh=80,r=26;
  x.fillStyle='rgba(8,14,18,.74)';
  x.beginPath();x.moveTo(left+r,top);x.arcTo(left+w,top,left+w,top+bh,r);x.arcTo(left+w,top+bh,left,top+bh,r);x.arcTo(left,top+bh,left,top,r);x.arcTo(left,top,left+w,top,r);x.closePath();x.fill();
  x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.fillText(label,256,top+bh/2+2);
  const tex=new T.CanvasTexture(c);tex.minFilter=T.LinearFilter;
  const sp=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthTest:false}));
  sp.scale.set(1.55,.39,1);sp.position.y=2.92;sp.renderOrder=999;
  return sp;
}

function applyPeer(p){
  if(!p||p.id===ONL.me.id)return;
  const info=ONL.presence.find(x=>x.id===p.id);
  let o=ONL.peers.get(p.id);
  if(!o){
    const soldier=createSoldier(T);const g=soldier.root;
    g.position.set(p.x,0,p.z);g.rotation.y=p.ry||0;scene.add(g);
    const nome=info?.nome||'Jogador';
    const tag=nameTag(nome);g.add(tag);
    o={g,soldier,tag,target:new T.Vector3(p.x,0,p.z),ry:p.ry||0,last:performance.now(),score:p.s||0,nome,action:p.a||'parado'};
    ONL.peers.set(p.id,o);
  }
  o.target.set(p.x,0,p.z);o.ry=p.ry||0;o.last=performance.now();o.score=p.s||0;o.action=p.a||'parado';
}

function refreshPeerNames(){
  for(const [id,o] of ONL.peers){
    const info=ONL.presence.find(x=>x.id===id);
    if(info&&info.nome&&o.nome!==info.nome){
      o.nome=info.nome;
      if(o.tag)o.g.remove(o.tag);
      o.tag=nameTag(o.nome);o.g.add(o.tag);
    }
  }
}

function renderPeers(dt){
  const now=performance.now();
  for(const [id,o] of ONL.peers){
    if(now-o.last>6000){scene.remove(o.g);ONL.peers.delete(id);continue}
    o.g.position.lerp(o.target,Math.min(1,dt*12));
    o.soldier?.animate(o.action||'parado',now/1000,dt);
    let d=o.ry-o.g.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));
    o.g.rotation.y+=d*Math.min(1,dt*12);
  }
}

function drawScoreboard(){
  const box=$('sb');
  if(!running||mode!=='ffa'){box.style.display='none';return}
  const rows=[{id:ONL.me.id,nome:ONL.me.username,s:Math.round(score),me:true}]
    .concat(ONL.presence.filter(p=>p.id!==ONL.me.id).map(p=>({id:p.id,nome:p.nome,s:Math.round(ONL.peers.get(p.id)?.score||0)})));
  rows.sort((a,b)=>b.s-a.s);
  box.innerHTML=rows.slice(0,8).map(r=>'<div class="sbrow'+(r.me?' me':'')+'"><span class="nm">'+escapeHtml(r.nome)+'</span><span class="pts">'+r.s+'</span></div>').join('');
  box.style.display='flex';
}

function drawRm(){
  const inRoom=!!ONL.sala;
  $('rm_main').style.display=inRoom?'none':'flex';
  $('rm_lobby').style.display=inRoom?'flex':'none';
  if(!inRoom){
    const q=$('rm_modes');q.innerHTML='';
    MODES.forEach(m=>{const d=mk('chip'+(m.id===rmMode?' on':''),m.n);d.onclick=()=>{rmMode=m.id;drawRm()};q.append(d)});
    const mq=$('rm_maps');mq.innerHTML='';
    MAPS.forEach(m=>{const d=mk('chip'+(m.id===rmMap?' on':''),m.n);d.title=m.d;d.onclick=()=>{rmMap=m.id;try{localStorage.setItem('zc_map',rmMap)}catch{};applyMap(rmMap);drawRm()};mq.append(d)});
    return;
  }
  const playing=ONL.room.status==='playing';
  $('lb_code').textContent=ONL.code;
  $('lb_title').textContent='Sala '+ONL.code;
  $('lb_mode').textContent='Modo: '+MODES.find(x=>x.id===ONL.room.mode).n;
  $('rm_status').textContent=playing?'Partida em andamento':'Aguardando jogadores';
  const pl=$('lb_pl');pl.innerHTML='';
  ONL.presence.forEach(p=>{
    const el=document.createElement('span');el.className='pl-chip';
    const av=document.createElement('span');av.className='av';av.setAttribute('style',avatarStyle(p.id));av.textContent=initials(p.nome);
    el.append(av,document.createTextNode(p.nome));
    if(p.id===ONL.room.host_id){const h=document.createElement('span');h.className='host';h.textContent='HOST';el.append(h)}
    if(p.id===ONL.me.id){const h=document.createElement('span');h.className='host';h.textContent='VOCÊ';el.append(h)}
    pl.append(el);
  });
  if(!ONL.presence.length)pl.append(mk('pl-chip','Conectando...'));
  $('lb_go').style.display=(ONL.isHost&&!playing)||playing?'block':'none';
  $('lb_go').textContent=playing?'Entrar na partida':'Iniciar partida';
  $('lb_w').textContent=ONL.isHost?(playing?'':'Quando todos entrarem, inicie a partida.'):(playing?'':'Aguardando o anfitrião iniciar...');
}

function updateOnl(){
  const on=!!ONL.sala;
  $('onl').style.display=on?'flex':'none';
  if(on){
    $('onl_code').textContent=ONL.code;
    const n=ONL.presence.length||1;
    $('onl_n').textContent=n+(n===1?' jogador':' jogadores');
  }
}

window.__onl=ONL;window.__P=P;window.__look=(y,p)=>{yaw=y;pitch=p};window.__spawn=spawn;window.__enemies=enemies;
function openRoomPanel(){$('rm_msg').textContent='';$('rm').style.display='flex';drawRm()}

function startMatch(modeId,mapId=rmMap){
  const m=MODES.find(x=>x.id===modeId);
  if(m)setMode(modeId);
  applyMap(mapId);
  $('rm').style.display='none';$('ov').style.display='none';
  reset();inGame=true;ONL.scoreSent=false;
  const a=R()*Math.PI*2,rr=3+R()*5;P.set(Math.cos(a)*rr,1.7,Math.sin(a)*rr);
  startGame();
  toastMsg('Partida iniciada');
}

function finishFfa(){if(!running)return;running=false;inGame=false;fire=false;document.exitPointerLock&&document.exitPointerLock();const rows=[{id:ONL.me?.id,nome:ONL.me?.username||'Você',s:score}].concat([...ONL.peers].map(([id,o])=>({id,nome:o.nome,s:o.score||0}))).sort((a,b)=>b.s-a.s);const win=rows[0];show('Parabéns, seu inútil',win?`${win.nome} venceu com ${win.s} kills.`:'Partida encerrada','Jogar de novo');submitScore()}

async function hostStart(){
  const res=await rpc('fl_start_room',{p_token:getToken(),p_code:ONL.code});
  if(!res||!res.ok){toastMsg(res?.error||'Não foi possível iniciar.');return}
  ONL.room.status='playing';
  ONL.sala?.send('inicio',{mode:ONL.room.mode,map:rmMap,at:Date.now()});
  startMatch(ONL.room.mode,rmMap);
}

function submitScore(){
  if(ONL.scoreSent||!ONL.me)return;
  ONL.scoreSent=true;
  rpc('fl_submit_score',{p_token:getToken(),p_code:ONL.code||'',p_mode:mode,p_score:Math.round(score),p_wave:Math.max(1,wave),p_duration:Math.round(time)})
    .then(r=>{if(r&&r.ok)toastMsg('Placar salvo online')});
}

async function leaveRoom(toLobby){
  const code=ONL.code;
  try{await ONL.sala?.leave()}catch(e){}
  ONL.sala=null;ONL.peers.forEach(o=>scene.remove(o.g));ONL.peers.clear();ONL.presence=[];
  if(code)await rpc('fl_leave_room',{p_token:getToken(),p_code:code});
  if(toLobby){location.href='/lobby.html';return}
  ONL.code=null;ONL.room=null;ONL.isHost=false;
  updateOnl();drawRm();openRoomPanel();
}

async function connectRoom(){
  ONL.sala=new Sala({code:ONL.code,me:ONL.me,handlers:{
    onPresence:list=>{
      ONL.presence=list;drawRm();updateOnl();refreshPeerNames();
      if(!ONL.isHost&&ONL.room&&!list.some(p=>p.id===ONL.room.host_id)&&list.length>1)toastMsg('O anfitrião saiu da sala');
      for(const id of Array.from(ONL.peers.keys()))if(!list.some(p=>p.id===id)){scene.remove(ONL.peers.get(id).g);ONL.peers.delete(id)}
    },
    onStart:p=>{ONL.room.status='playing';startMatch(p.mode||ONL.room.mode,p.map||rmMap)},
    onPos:p=>applyPeer(p),
    onNote:p=>{if(p&&p.texto)toastMsg(p.texto)},
    onHit:p=>{if(mode==='ffa'&&p?.target===ONL.me?.id)hurt(Number(p.dmg)||0,p.attacker)},
    onKill:p=>receiveKill(p),
    onEnd:p=>{if(mode==='ffa')finishFfa()},
  }});
  try{await ONL.sala.connect()}catch(e){toastMsg('Sem conexão com a sala. Tente de novo.');ONL.sala=null;openRoomPanel();return}
  drawRm();updateOnl();
}

async function enterRoom(code){
  ONL.code=code;
  let st=await rpc('fl_room_state',{p_token:getToken(),p_code:code});
  if(!st||!st.ok){toastMsg(st?.error||'Sala não encontrada.');ONL.code=null;openRoomPanel();return}
  if(!st.is_member){
    const j=await rpc('fl_join_room',{p_token:getToken(),p_code:code});
    if(!j||!j.ok){toastMsg(j?.error||'Não foi possível entrar na sala.');ONL.code=null;openRoomPanel();return}
    st=await rpc('fl_room_state',{p_token:getToken(),p_code:code});
    if(!st||!st.ok){toastMsg('Sala não encontrada.');ONL.code=null;openRoomPanel();return}
  }
  ONL.room=st.room;ONL.isHost=st.room.host_id===ONL.me.id;
  await connectRoom();
  $('rm').style.display='flex';
  if(ONL.room.status==='playing')startMatch(ONL.room.mode);
}

$('rb').onclick=openRoomPanel;
$('onl').onclick=openRoomPanel;
$('rm_back').onclick=()=>{$('rm').style.display='none'};
$('rm_solo').onclick=()=>{if(touch)lockLandscape();$('rm').style.display='none';startGame()};
$('rm_new').onclick=async()=>{
  const res=await rpc('fl_create_room',{p_token:getToken(),p_mode:rmMode});
  if(!res||!res.ok){$('rm_msg').textContent=res?.error||'Não foi possível criar a sala.';return}
  location.href='/game.html?sala='+res.room.code;
};
$('rm_join').onclick=async()=>{
  const c=$('rm_code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(c.length!==5){$('rm_msg').textContent='Digite o código de 5 caracteres.';return}
  const res=await rpc('fl_join_room',{p_token:getToken(),p_code:c});
  if(!res||!res.ok){$('rm_msg').textContent=res?.error||'Sala não encontrada.';return}
  location.href='/game.html?sala='+res.room.code;
};
$('rm_code').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)});
$('lb_go').onclick=()=>{
  if(!ONL.room)return;
  if(touch)lockLandscape();
  if(ONL.room.status==='playing'||!ONL.isHost){startMatch(ONL.room.mode);return}
  hostStart();
};
$('lb_cp').onclick=async()=>{
  if(!ONL.code)return;
  const ok=await copyText(ONL.code);
  $('lb_cp').textContent=ok?'Copiado!':'Código: '+ONL.code;
  setTimeout(()=>{$('lb_cp').textContent='Copiar código'},1400);
};
$('lb_out').onclick=()=>leaveRoom(true);

addEventListener('beforeunload',()=>{
  if(!ONL.code)return;
  try{
    fetch(SUPABASE_URL+'/rest/v1/rpc/fl_leave_room',{method:'POST',keepalive:true,
      headers:{apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+SUPABASE_ANON_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({p_token:getToken(),p_code:ONL.code})});
  }catch(e){}
});

async function bootOnline(){
  const sess=await fetchSession();
  if(!sess){goLogin('/game.html'+location.search);return}
  ONL.me=sess.player;
  const urlCode=(new URLSearchParams(location.search).get('sala')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
  const code=urlCode||(sess.room&&sess.room.code)||'';
  if(!code){openRoomPanel();return}
  await enterRoom(code);
}

applyCfg();layout();
const clock=new T.Clock();
(function loop(){requestAnimationFrame(loop);const dt=Math.min(clock.getDelta(),.05);if(running)update(dt);renderPeers(dt);ONL.sbT-=dt;if(ONL.sbT<=0){ONL.sbT=.5;drawScoreboard()}rd.render(scene,cam);if(pvOpen){pvG.rotation.y+=dt*.8;pv.render(pvS,pvC)}})();
bootOnline();
