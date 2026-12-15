// Soldado 3D procedural adaptado de soldado-3d.html.
// Não depende de modelos externos: funciona com o Three.js já carregado no jogo.
export function createSoldier(T) {
  const mat = (c) => new T.MeshLambertMaterial({ color:c, flatShading:true });
  const AREIA=0xc9a56c, CREME=0xe0c896, MARROM=0x8a6a43, OLIVA=0x7c7747, CINZA=0x55565a, ESCURO=0x2b2e38;
  const root=new T.Group(), body=new T.Group(), hips=new T.Group(), gun=new T.Group();
  root.add(hips,body); body.position.y=1.5; hips.position.y=1.3;
  const box=(p,w,h,d,c,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.castShadow=true;p.add(m);return m};
  const limb=(p,w,h,d,c,x,y,z)=>box(p,w,h,d,c,x,y,z);
  box(hips,1.05,.4,.65,MARROM,0,.2,0);box(hips,1.12,.14,.72,ESCURO,0,.42,0);
  box(body,1.15,1.2,.7,AREIA,0,.8,0);box(body,1.25,.85,.82,MARROM,0,.72,0);
  [-.38,0,.38].forEach(x=>{box(body,.3,.44,.2,CREME,x,.52,.47);box(body,.1,.18,.04,ESCURO,x,.6,.58)});
  box(body,.8,.8,.3,OLIVA,0,.9,-.52);[-.72,.72].forEach(x=>{box(body,.45,.38,.56,OLIVA,x,1.22,0);box(body,.28,.24,.06,CREME,x,1.22,.3)});
  const head=new T.Group();head.position.set(0,1.5,0);body.add(head);
  box(head,.85,.65,.75,AREIA,0,.3,0);box(head,.95,.28,.14,ESCURO,0,.45,.41);box(head,.55,.3,.2,CREME,0,.14,.42);
  box(head,.28,.32,.14,MARROM,0,.95,.62);box(head,.14,.18,.04,ESCURO,0,.95,.7);
  [-1,1].forEach(s=>{box(head,.2,.46,.4,MARROM,s*.57,.36,0);box(head,.1,.16,.52,CINZA,s*.66,.68,.05)});
  box(gun,.2,.28,.9,CINZA,0,0,.1);box(gun,.18,.3,.45,ESCURO,0,-.03,-.55);box(gun,.24,.22,.55,MARROM,0,0,.8);box(gun,.09,.09,.45,ESCURO,0,.03,1.28);box(gun,.17,.17,.24,CINZA,0,.03,1.55);box(gun,.14,.48,.24,CINZA,0,-.36,.28);
  gun.position.set(.58,1.3,.46);body.add(gun);
  const flash=new T.Mesh(new T.OctahedronGeometry(.22),new T.MeshBasicMaterial({color:0xffc93c}));flash.position.set(0,.03,1.9);flash.visible=false;gun.add(flash);
  function makeArm(side){const g=new T.Group();g.position.set(side*.72,1.15,0);body.add(g);limb(g,.3,.7,.3,side<0?AREIA:AREIA,0,-.2,0);const fore=new T.Group();fore.position.set(0,-.55,.04);g.add(fore);limb(fore,.25,.55,.25,CREME,0,-.25,0);return {g,fore}}
  function makeLeg(side){const g=new T.Group();g.position.set(side*.36,-.02,0);hips.add(g);limb(g,.3,.55,.3,MARROM,0,.27,0);const shin=new T.Group();shin.position.set(0,-.55,0);g.add(shin);limb(shin,.32,.58,.32,CREME,0,-.25,0);box(shin,.42,.16,.65,CINZA,0,-.55,.12);return {g,shin}}
  const armL=makeArm(-1),armR=makeArm(1),legL=makeLeg(-1),legR=makeLeg(1);
  root.scale.setScalar(.82);root.userData.soldier=true;
  function animate(action,t,dt){
    const moving=action==='andar'||action==='correr', run=action==='correr', p=t*(run?10:5.5), amp=run?.65:.3;
    body.rotation.x+=(action==='agachar'?.2:run?.12:.0-body.rotation.x)*Math.min(1,dt*12);
    hips.position.y+=(action==='agachar'?-.18:0-hips.position.y)*Math.min(1,dt*10);
    if(moving){legL.g.rotation.x=Math.sin(p)*amp;legR.g.rotation.x=Math.sin(p+Math.PI)*amp;armL.g.rotation.x=Math.sin(p+Math.PI)*amp*.7;armR.g.rotation.x=Math.sin(p)*amp*.7;}
    else {legL.g.rotation.x*=.82;legR.g.rotation.x*=.82;armL.g.rotation.x*=.82;armR.g.rotation.x*=.82;}
    if(action==='atirar'){gun.position.z=.46-(Math.sin(t*14)>0? .08:0);flash.visible=Math.sin(t*14)>0;}
    else {gun.position.z+=(.46-gun.position.z)*Math.min(1,dt*15);flash.visible=false;}
    if(action==='pular'){root.position.y=.12+Math.abs(Math.sin(t*5))*.15;}
    else root.position.y+=(0-root.position.y)*Math.min(1,dt*12);
    if(action==='acenar'){armR.g.rotation.z=-.7;armR.fore.rotation.z=Math.sin(t*9)*.35;}else armR.g.rotation.z*=.82;
  }
  return {root,animate,head};
}
