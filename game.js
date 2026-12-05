'use strict';
/* عيلة القمر - Moon Family. Original game, original art. */
const W = 720, H = 1280;
const cv = document.getElementById('g');
const ctx = cv.getContext('2d');

/* ---------- helpers ---------- */
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const an = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
const fmt = n => { n = Math.floor(n); if (n>=1e6) return (n/1e6).toFixed(2)+'M'; if (n>=1000) return (n/1000).toFixed(2).replace(/\.?0+$/,'')+'k'; return String(n); };
const rnd = (a,b)=>a+Math.random()*(b-a);
let NOW = 0;

/* ---------- audio (all synthesized, headless-safe) ---------- */
const SND = { ctx:null, master:null, musGain:null, sfxGain:null, on:true, mus:.5, sfx:.7 };
function sndInit(){ if (SND.ctx) return true; const A = window.AudioContext||window.webkitAudioContext; if(!A) return false;
  try { SND.ctx = new A(); SND.master = SND.ctx.createGain(); SND.master.gain.value = SND.on?1:0; SND.master.connect(SND.ctx.destination);
    SND.musGain = SND.ctx.createGain(); SND.musGain.gain.value = SND.mus*.18; SND.musGain.connect(SND.master);
    SND.sfxGain = SND.ctx.createGain(); SND.sfxGain.gain.value = SND.sfx*.9; SND.sfxGain.connect(SND.master);
    musicStart(); return true; } catch(e){ return false; } }
function tone(f, dur, type, vol, t0, dest){ if(!SND.ctx) return; const o=SND.ctx.createOscillator(), g=SND.ctx.createGain();
  o.type=type||'sine'; o.frequency.value=f; const t=(t0||SND.ctx.currentTime);
  g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol||.2,t+.015); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); g.connect(dest||SND.sfxGain); o.start(t); o.stop(t+dur+.05); }
function sfx(n){ if(!SND.ctx||!SND.on) return; const t=SND.ctx.currentTime;
  if(n==='tap') tone(620,.07,'triangle',.15,t);
  else if(n==='coin'){ tone(880,.09,'sine',.16,t); tone(1320,.12,'sine',.12,t+.05); }
  else if(n==='buy'){ [523,659,784].forEach((f,i)=>tone(f,.12,'triangle',.16,t+i*.07)); }
  else if(n==='level'){ [659,784,988,1319].forEach((f,i)=>tone(f,.14,'sine',.15,t+i*.06)); }
  else if(n==='pop'){ tone(392,.08,'square',.07,t); tone(523,.1,'square',.06,t+.06); }
  else if(n==='sad'){ tone(330,.18,'sine',.12,t); tone(262,.25,'sine',.1,t+.14); }
  else if(n==='gift'){ [784,880,1047,1319,1568].forEach((f,i)=>tone(f,.13,'triangle',.13,t+i*.06)); } }
const MELODY = [523,587,659,784,880,784,659,587];
let musStep = 0;
function musicStart(){ if(!SND.ctx) return; setInterval(()=>{ if(!SND.on||!SND.ctx) return;
  const t=SND.ctx.currentTime; const f=MELODY[musStep%MELODY.length]; musStep++;
  tone(f,.5,'sine',.10,t,SND.musGain); tone(f/2,.6,'sine',.05,t,SND.musGain);
}, 620); }

/* ---------- assets ---------- */
const IMG = {};
const IMGS = ['man','woman','boy','girl','man_blink','woman_blink','boy_blink','girl_blink'];
let bgImg = null, loaded = 0, loadTotal = IMGS.length + 1;
function loadAssets(done){
  const b = new Image(); b.onload = ()=>{bgImg=b; tick();}; b.onerror = tick; b.src = 'assets/bg.jpg';
  IMGS.forEach(n=>{ const im=new Image(); im.onload=()=>{IMG[n]=im;tick();}; im.onerror=tick; im.src='assets/'+n+'.png'; });
  function tick(){ loaded++; if(loaded>=loadTotal) done(); }
}

/* ---------- game data ---------- */
const KINDS = { man:{base:2,label:'ذكر'}, woman:{base:2,label:'أنثى'}, boy:{base:1,label:'ولد'}, girl:{base:1,label:'بنت'} };
const BOY_NAMES = ['سليم','يوسف','حمزة','زين','آدم'];
const GIRL_NAMES = ['لينا','ملك','حبيبة','نور','سارة'];
const FRAMES = ['#f5b8c9','#a9c8ef','#a9dfc0','#f5dfa8','#cdb8ec','#f5efa8'];
const FRAME_NAMES = ['وردي','أزرق','نعناعي','عسلي','موف','أصفر'];
const STICKERS = ['none','glasses','crown','bow'];
const STICKER_NAMES = { none:'بدون', glasses:'نظارة', crown:'تاج', bow:'فيونكة' };
const SHOP = [
  { id:'boy',  t:'بيبي ولد',  price:400,  desc:'عضو جديد في الشجرة', kind:'boy' },
  { id:'girl', t:'بيبي بنت',  price:400,  desc:'عضوة جديدة في الشجرة', kind:'girl' },
  { id:'flowers', t:'جنينة ورد', price:250, once:true, desc:'ورد مليان قدام البيت' },
  { id:'tree', t:'شجرة كرز',  price:600,  once:true, desc:'شجرة وردي جنب البيت' },
  { id:'gems', t:'٣ ألماس',   price:1500, desc:'حوّلي كوينز لألماس', giveGems:3 },
];
const BOY_COST = 400;

/* ---------- state ---------- */
let st = null;
function defaultState(){ return {
  v:1, coins:60, gems:2, day:1, dayT:0,
  spent:0, earned:0,
  members:[
    { id:1, kind:'man',   name:'سامي', age:34, lv:1, frame:1, sticker:'none', ageT:0 },
    { id:2, kind:'woman', name:'دينا', age:31, lv:1, frame:0, sticker:'bow',  ageT:0 },
  ],
  nextId:3,
  owned:{}, customSeen:false,
  daily:{ date:'', claimed:false },
  snd:{ on:true, mus:.5, sfx:.7 },
  lastTs:Date.now(),
};}
function save(){ try { st.lastTs = Date.now(); localStorage.setItem('moonfam_v1', JSON.stringify(st)); } catch(e){} }
function load(){ try { const s = localStorage.getItem('moonfam_v1'); if (s) { const d = JSON.parse(s); if (d && d.v===1) { st = d; if(!st.snd) st.snd={on:true,mus:.5,sfx:.7}; if(!st.daily) st.daily={date:'',claimed:false}; return; } } } catch(e){} st = defaultState(); }

/* ---------- economy ---------- */
const rateOf = m => KINDS[m.kind].base * (1 + 0.6*(m.lv-1));
const totalRate = () => st.members.reduce((s,m)=>s+rateOf(m),0);
const lvCost = m => Math.round(40 * Math.pow(1.7, m.lv-1));
function nextGoal(){ for (const it of SHOP) { if (it.once && st.owned[it.id]) continue; if (it.price > st.coins) return it; } return null; }

/* ---------- fx ---------- */
const parts = [];
function coinFly(x,y){ parts.push({t:'coin',x,y,sx:x,sy:y,tx:608,ty:52,age:0,dur:.7}); }
function heartBurst(x,y){ for(let i=0;i<7;i++) parts.push({t:'heart',x:x+rnd(-30,30),y:y+rnd(-10,10),vx:rnd(-30,30),vy:rnd(-90,-40),age:0,dur:1.1}); }
function confetti(){ for(let i=0;i<46;i++) parts.push({t:'conf',x:360+rnd(-140,140),y:430+rnd(-60,60),vx:rnd(-120,120),vy:rnd(-160,-30),rot:rnd(0,6),c:FRAMES[i%FRAMES.length],age:0,dur:1.6}); }
function sparkle(x,y){ for(let i=0;i<10;i++) parts.push({t:'star',x:x+rnd(-50,50),y:y+rnd(-60,40),age:0,dur:rnd(.5,.9)}); }
const toasts = [];
function toast(msg){ toasts.push({msg, age:0}); }
function newMemberPop(x,y){ sparkle(x,y); }

/* ---------- layout of the tree ---------- */
function memberPos(i){
  const m = st.members[i];
  const parents = st.members.filter(x=>x.kind==='man'||x.kind==='woman');
  const kids = st.members.filter(x=>x.kind==='boy'||x.kind==='girl');
  if (m.kind==='man')   return {x:250, y:430};
  if (m.kind==='woman') return {x:470, y:430};
  const ki = kids.indexOf(m);
  const n = kids.length;
  const spread = Math.min(n,4);
  const startX = 360 - (spread-1)*85;
  const row = Math.floor(ki/4);
  const col = ki%4 - (4 - Math.min(n - row*4, 4)) + (Math.min(n - row*4,4)-1) ;
  const cnt = Math.min(n - row*4, 4);
  const x = 360 - (cnt-1)*85 + (ki - row*4)*170;
  return {x, y:700 + row*210};
}
const CARD_W = 150, CARD_H = 196;

/* ---------- ui state ---------- */
const ui = { sheet:null, sel:null, sheetAnim:0, custTab:'frame' };
const sideBtns = [
  { id:'shop',  label:'المحل' },
  { id:'gift',  label:'هدية' },
  { id:'set',   label:'إعدادات' },
];

/* ---------- actions ---------- */
function openSheet(s){ ui.sheet = s; ui.sheetAnim = 0; sfx('tap'); }
function closeSheet(){ ui.sheet = null; sfx('tap'); }
function buyItem(it){
  if (it.once && st.owned[it.id]) return;
  if (st.coins < it.price) { sfx('sad'); toast('مش معاكي كوينز كفاية'); return; }
  st.coins -= it.price; st.spent += it.price;
  if (it.kind){
    const taken = st.members.map(m=>m.name);
    const pool = it.kind==='boy'?BOY_NAMES:GIRL_NAMES;
    const name = pool.find(n=>!taken.includes(n)) || pool[0];
    st.members.push({ id:st.nextId++, kind:it.kind, name, age:0, lv:1, frame: it.kind==='boy'?1:0, sticker:'none', ageT:0, bornT:NOW });
    confetti(); sfx('buy'); toast('مبروك! '+name+' جه العيلة');
  } else if (it.giveGems){ st.gems += it.giveGems; sparkle(360,500); sfx('gift'); toast('+٣ ألماس'); }
  else { st.owned[it.id]=1; sparkle(360,950); sfx('buy'); toast('اتضاف: '+it.t); }
  save();
}
function levelUp(m){
  const c = lvCost(m);
  if (st.coins < c){ sfx('sad'); toast('محتاجة '+fmt(c)+' كوينز'); return; }
  st.coins -= c; st.spent += c; m.lv++;
  const p = memberPos(st.members.indexOf(m));
  heartBurst(p.x, p.y-40); sfx('level'); toast(m.name+' بقى لفل '+an(m.lv));
  save();
}
function claimGift(){
  const today = new Date().toDateString();
  if (st.daily.date === today && st.daily.claimed){ toast('خدتي هديتك النهاردة، تعالي بكرة'); sfx('sad'); return; }
  st.daily = { date:today, claimed:true };
  st.coins += 120; st.gems += 1; st.earned += 120;
  confetti(); sfx('gift'); toast('هدية النهاردة: ١٢٠ كوينز + ١ ألماسة'); save();
}

/* ---------- input ---------- */
const hit = { sheets:{}, cards:[], side:[], hudGift:false };
cv.addEventListener('pointerdown', e=>{
  const r = cv.getBoundingClientRect();
  const sx = cv.width / r.width, sy = cv.height / r.height;
  const x = (e.clientX - r.left)*sx, y = (e.clientY - r.top)*sy;
  sndInit();
  handleTap(x,y);
});
function handleTap(x,y){
  if (ui.sheet){ sheetTap(x,y); return; }
  for (const b of hit.side){ if (x>b.x-44&&x<b.x+44&&y>b.y-44&&y<b.y+44){
    if (b.id==='shop') openSheet('shop');
    else if (b.id==='gift') claimGift();
    else openSheet('set');
    return; } }
  for (const c of hit.cards){ if (x>c.x-CARD_W/2&&x<c.x+CARD_W/2&&y>c.y-CARD_H/2&&y<c.y+CARD_H/2){
    ui.sel = st.members[c.i]; openSheet('member'); return; } }
}
function sheetTap(x,y){
  const bx = 30, bw = W-60, by = 330, bh = 880;
  if (x < bx-8 || x > bx+bw+8 || y < by-60 || y > by+bh+14){ closeSheet(); return; }
  if (x > bx+bw-56 && y > by-46 && y < by+2){ closeSheet(); return; }
  if (ui.sheet==='shop'){
    for (let i=0;i<SHOP.length;i++){ const iy = by+120+i*128;
      if (y>iy&&y<iy+116){ buyItem(SHOP[i]); return; } }
  } else if (ui.sheet==='member' && ui.sel){
    const m = ui.sel;
    if (y>by+560&&y<by+640) { levelUp(m); return; }
    if (y>by+660&&y<by+740) { ui.custTab='frame'; openSheet('custom'); return; }
  } else if (ui.sheet==='custom' && ui.sel){
    const m = ui.sel;
    for(let i=0;i<FRAMES.length;i++){ const fx = bx+70+(i%3)*180, fy = by+350 + Math.floor(i/3)*90;
      if (x>fx&&x<fx+160&&y>fy&&y<fy+70){ m.frame=i; sfx('pop'); save(); return; } }
    for(let i=0;i<STICKERS.length;i++){ const fx = bx+40+i*150;
      if (x>fx&&x<fx+140&&y>by+630&&y<by+694){ m.sticker=STICKERS[i]; sfx('pop'); save(); return; } }
    if (y>by+760&&y<by+840){ openSheet('member'); return; }
  } else if (ui.sheet==='set'){
    if (y>by+170&&y<by+230){ const t=clamp((x-(bx+120))/(bw-240),0,1); st.snd.mus=t; SND.mus=t; if(SND.musGain)SND.musGain.gain.value=t*.18; save(); return; }
    if (y>by+290&&y<by+350){ const t=clamp((x-(bx+120))/(bw-240),0,1); st.snd.sfx=t; SND.sfx=t; if(SND.sfxGain)SND.sfxGain.gain.value=t*.9; save(); return; }
    if (y>by+420&&y<by+500){ st.snd.on=!st.snd.on; SND.on=st.snd.on; if(SND.master)SND.master.gain.value=SND.on?1:0; save(); sfx('tap'); return; }
  }
}

/* ---------- drawing ---------- */
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function text(s,x,y,size,color,align,weight){ ctx.fillStyle=color||'#4a3b32'; ctx.font=(weight||'bold')+' '+size+'px "Segoe UI", Tahoma, Arial, sans-serif'; ctx.textAlign=align||'center'; ctx.textBaseline='middle'; ctx.fillText(s,x,y); }
function coin(x,y,r){ ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.strokeStyle='#c9962e'; ctx.lineWidth=2.5; ctx.stroke(); text('ج',x,y+1,r*1.1,'#8a6420'); }
function gem(x,y,s){ ctx.fillStyle='#8ed7f5'; ctx.beginPath(); ctx.moveTo(x,y-s); ctx.lineTo(x+s*.8,y); ctx.lineTo(x,y+s); ctx.lineTo(x-s*.8,y); ctx.closePath(); ctx.fill(); ctx.strokeStyle='#4fa8cf'; ctx.lineWidth=2; ctx.stroke(); }
function drawSticker(s,x,y){
  if (s==='glasses'){ ctx.strokeStyle='#3a3230'; ctx.lineWidth=5;
    ctx.beginPath(); ctx.arc(x-30,y,22,0,7); ctx.stroke(); ctx.beginPath(); ctx.arc(x+30,y,22,0,7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x-8,y); ctx.lineTo(x+8,y); ctx.stroke(); }
  else if (s==='crown'){ ctx.fillStyle='#f5c85e'; ctx.strokeStyle='#c9962e'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(x-34,y+8); ctx.lineTo(x-34,y-16); ctx.lineTo(x-17,y-2); ctx.lineTo(x,y-24); ctx.lineTo(x+17,y-2); ctx.lineTo(x+34,y-16); ctx.lineTo(x+34,y+8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (s==='bow'){ ctx.fillStyle='#ef7d9b';
    ctx.beginPath(); ctx.ellipse(x-16,y-18,16,11,-.4,0,7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x+16,y-18,16,11,.4,0,7); ctx.fill();
    ctx.fillStyle='#d95d7f'; ctx.beginPath(); ctx.arc(x,y-18,7,0,7); ctx.fill(); }
}
function drawPortrait(m, x, y, r, blink){
  const key = m.kind + (blink?'_blink':'');
  const im = IMG[key] || IMG[m.kind];
  ctx.save();
  ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.clip();
  ctx.fillStyle='#fff7ee'; ctx.fillRect(x-r,y-r,r*2,r*2);
  if (im) ctx.drawImage(im, x-r, y-r, r*2, r*2);
  ctx.restore();
  ctx.strokeStyle='rgba(120,80,60,.35)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
  drawSticker(m.sticker, x, y - r*0.1);
}
function drawCard(m, i){
  const p = memberPos(i);
  const bob = Math.sin(NOW*1.6 + i*1.7)*5;
  const y = p.y + bob;
  const born = m.bornT!==undefined ? clamp((NOW-m.bornT)/.6,0,1) : 1;
  const sc = .3 + .7*born;
  ctx.save(); ctx.translate(p.x, y); ctx.scale(sc,sc);
  ctx.fillStyle = FRAMES[m.frame%FRAMES.length];
  rr(-CARD_W/2,-CARD_H/2,CARD_W,CARD_H,26); ctx.fill();
  ctx.strokeStyle='rgba(90,60,50,.4)'; ctx.lineWidth=4; ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.55)'; rr(-CARD_W/2+8,-CARD_H/2+8,CARD_W-16,CARD_H-16,20); ctx.fill();
  const blink = (m._blinkUntil||0) > NOW;
  drawPortrait(m, 0, -34, 52, blink);
  ctx.font = 'bold 30px "Segoe UI", Tahoma, Arial, sans-serif';
  const nW = Math.min(CARD_W-24, ctx.measureText(m.name).width + 22);
  ctx.fillStyle='rgba(255,255,255,.78)'; rr(-nW/2, 21, nW, 36, 16); ctx.fill();
  text(m.name, 0, 39, 30, '#4a3b32');
  text(an(m.age)+' سنة', 0, 74, 22, '#8a7566', 'center', 'normal');
  const lvTxt = an(m.lv);
  ctx.font = 'bold 22px "Segoe UI", Tahoma, Arial, sans-serif';
  const lvW = Math.max(40, ctx.measureText(lvTxt).width + 24);
  ctx.fillStyle='#f5c85e'; rr(CARD_W/2-8-lvW,-CARD_H/2+8,lvW,36,12); ctx.fill();
  text(lvTxt, CARD_W/2-8-lvW/2, -CARD_H/2+27, 22, '#7a5a1a');
  for (let s=0;s<Math.min(m.lv,5);s++){ const sx2 = -CARD_W/2+22+s*22; ctx.fillStyle='#f5c85e';
    ctx.beginPath(); ctx.arc(sx2, CARD_H/2-18, 8, 0, 7); ctx.fill(); ctx.strokeStyle='#c9962e'; ctx.lineWidth=1.5; ctx.stroke(); }
  ctx.restore();
  hit.cards.push({i, x:p.x, y});
  return {x:p.x, y};
}
function drawTree(){
  hit.cards.length = 0;
  const kids = st.members.map((m,i)=>({m,i})).filter(o=>o.m.kind==='boy'||o.m.kind==='girl');
  ctx.strokeStyle='rgba(120,90,70,.55)'; ctx.lineWidth=6; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(250,430); ctx.lineTo(470,430); ctx.stroke();
  if (kids.length){
    const midY = 565;
    ctx.beginPath(); ctx.moveTo(360,430); ctx.lineTo(360,midY); ctx.stroke();
    for (const k of kids){ const p = memberPos(k.i);
      ctx.beginPath(); ctx.moveTo(360,midY); ctx.lineTo(p.x,midY); ctx.lineTo(p.x,p.y-CARD_H/2-4); ctx.stroke(); }
  }
  st.members.forEach((m,i)=>drawCard(m,i));
}
function drawBg(){
  if (bgImg) ctx.drawImage(bgImg,0,0,W,H); else { ctx.fillStyle='#bfe8d8'; ctx.fillRect(0,0,W,H); }
  ctx.fillStyle='rgba(255,255,255,.8)';
  for (let i=0;i<3;i++){ const cx = ((NOW*12 + i*260) % (W+240)) - 120; const cy = 150 + i*70;
    ctx.beginPath(); ctx.ellipse(cx,cy,70,26,0,0,7); ctx.ellipse(cx+40,cy+8,50,20,0,0,7); ctx.ellipse(cx-44,cy+10,44,17,0,0,7); ctx.fill(); }
  for (let i=0;i<10;i++){ const a = .3+.7*Math.abs(Math.sin(NOW*1.2+i*2.1));
    ctx.fillStyle='rgba(255,250,200,'+(a*.8)+')'; const sx2=(i*73)%680+20, sy2=(i*97)%260+30;
    ctx.beginPath(); ctx.arc(sx2,sy2,2.6,0,7); ctx.fill(); }
  if (st.owned.flowers){ for (let i=0;i<8;i++){ const fx=60+i*85, fy=1130+((i%2)*26);
    ctx.strokeStyle='#5d9b58'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(fx,fy+34); ctx.lineTo(fx,fy); ctx.stroke();
    ctx.fillStyle=FRAMES[i%FRAMES.length]; for(let p2=0;p2<5;p2++){ const an2=p2*1.256+NOW*.3;
      ctx.beginPath(); ctx.arc(fx+Math.cos(an2)*11, fy+Math.sin(an2)*11, 8,0,7); ctx.fill(); }
    ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(fx,fy,7,0,7); ctx.fill(); } }
  if (st.owned.tree){ ctx.save(); ctx.translate(105,880);
    ctx.strokeStyle='#7a5a3a'; ctx.lineWidth=14; ctx.beginPath(); ctx.moveTo(0,130); ctx.lineTo(0,20); ctx.stroke();
    ctx.fillStyle='#f5b8c9'; for (const o of [[-40,10,42],[30,-10,46],[0,-50,50],[-15,-25,40],[25,25,34]]){
      ctx.beginPath(); ctx.arc(o[0],o[1],o[2],0,7); ctx.fill(); }
    ctx.fillStyle='rgba(245,184,201,.9)'; for(let i=0;i<5;i++){ const px2=-50+((NOW*22+i*37)%110), py2=-40+((NOW*14+i*51)%160);
      ctx.beginPath(); ctx.ellipse(px2,py2,7,4,.6,0,7); ctx.fill(); }
    ctx.restore(); }
}
function drawHud(){
  hit.side.length = 0;
  ctx.fillStyle='rgba(255,252,244,.92)'; rr(20,18,W-40,72,36); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=3; ctx.stroke();
  coin(W-64,54,20); text(fmt(st.coins), W-100, 54, 30, '#7a5a1a', 'right');
  gem(W-250,54,18); text(an(st.gems), W-282, 54, 30, '#2e6a8a', 'right');
  ctx.fillStyle='#cdb8ec'; rr(44,30,110,48,24); ctx.fill();
  text('اليوم '+an(st.day), 99, 54, 24, '#5a4690');
  const goal = nextGoal();
  ctx.fillStyle='rgba(255,252,244,.92)'; rr(20,100,W-40,58,29); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.25)'; ctx.lineWidth=2.5; ctx.stroke();
  if (goal){
    const p = clamp(st.coins/goal.price,0,1);
    ctx.fillStyle='#ef7d9b'; rr(30,110,(W-60)*p,38,19); ctx.fill();
    text('وفّي على: '+goal.t+' ('+fmt(goal.price)+')', W/2, 129, 24, p>.5?'#fff':'#7a5a4a');
  } else text('العيلة مكملة، جمعي اللي تعرفي عليه!', W/2, 129, 24, '#7a5a4a');
  sideBtns.forEach((b,i)=>{ const bx=W-56, by=200+i*118; b.x=bx; b.y=by; hit.side.push(b);
    ctx.fillStyle='rgba(255,252,244,.95)'; ctx.beginPath(); ctx.arc(bx,by,42,0,7); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
    if (b.id==='shop'){ ctx.fillStyle='#ef7d9b'; rr(bx-18,by-8,36,26,6); ctx.fill(); ctx.strokeStyle='#b95d78'; ctx.lineWidth=3; ctx.stroke();
      ctx.beginPath(); ctx.arc(bx,by-8,12,Math.PI,0); ctx.stroke(); }
    else if (b.id==='gift'){ ctx.fillStyle='#8ed7f5'; rr(bx-16,by-4,32,22,4); ctx.fill(); ctx.fillStyle='#5aa8cf'; rr(bx-20,by-14,40,12,4); ctx.fill();
      ctx.strokeStyle='#3f88ad'; ctx.lineWidth=2.5; ctx.strokeRect(bx-16,by-4,32,22); }
    else { ctx.strokeStyle='#8a7566'; ctx.lineWidth=5; ctx.beginPath(); ctx.arc(bx,by,16,0,7); ctx.stroke();
      for(let g2=0;g2<8;g2++){ const ga=g2*Math.PI/4; ctx.beginPath(); ctx.moveTo(bx+Math.cos(ga)*16,by+Math.sin(ga)*16); ctx.lineTo(bx+Math.cos(ga)*24,by+Math.sin(ga)*24); ctx.stroke(); } }
    text(b.label, bx, by+56, 18, '#6a5546');
    if (b.id==='gift'){ const today=new Date().toDateString();
      if (!(st.daily.date===today&&st.daily.claimed)){ ctx.fillStyle='#e04848'; ctx.beginPath(); ctx.arc(bx+30,by-30,14,0,7); ctx.fill(); text('!',bx+30,by-29,22,'#fff'); } }
  });
}
function drawParts(){
  for (let i=parts.length-1;i>=0;i--){ const p=parts[i]; p.age+=1/60; const t=p.age/p.dur;
    if (t>=1){ parts.splice(i,1); continue; }
    if (p.t==='coin'){ const e=t*t*(3-2*t); const x=p.sx+(p.tx-p.sx)*e, y=p.sy+(p.ty-p.sy)*e - Math.sin(t*Math.PI)*120;
      coin(x,y,16*(1-t*.3)); }
    else if (p.t==='heart'){ ctx.globalAlpha=1-t; ctx.fillStyle='#ef7d9b'; const hx=p.x+p.vx*t, hy=p.y+p.vy*t;
      ctx.beginPath(); ctx.arc(hx-6,hy-3,7,0,7); ctx.arc(hx+6,hy-3,7,0,7); ctx.lineTo(hx,hy+12); ctx.fill(); ctx.globalAlpha=1; }
    else if (p.t==='conf'){ ctx.globalAlpha=1-t*.6; ctx.fillStyle=p.c; ctx.save(); ctx.translate(p.x+p.vx*t, p.y+p.vy*t+t*t*160); ctx.rotate(p.rot+t*5); ctx.fillRect(-7,-5,14,10); ctx.restore(); ctx.globalAlpha=1; }
    else if (p.t==='star'){ ctx.globalAlpha=1-t; ctx.fillStyle='#fff3b0'; const s2=10*(1-t);
      ctx.save(); ctx.translate(p.x,p.y-t*40); ctx.rotate(t*3); ctx.fillRect(-s2/2,-s2/2,s2,s2); ctx.restore(); ctx.globalAlpha=1; }
    else if (p.t==='ring'){ ctx.globalAlpha=1-t; ctx.strokeStyle='#f5c85e'; ctx.lineWidth=6*(1-t);
      ctx.beginPath(); ctx.arc(p.x,p.y,40+t*160,0,7); ctx.stroke(); ctx.globalAlpha=1; }
  }
  let slot = 0;
  for (let i=toasts.length-1;i>=0;i--){ const t2=toasts[i]; t2.age+=1/60; if (t2.age>1.9){ toasts.splice(i,1); continue; }
    const a = t2.age<.2?t2.age/.2 : t2.age>1.5 ? (1.9-t2.age)/.4 : 1;
    if (slot < 2){ const ty = 214 + slot*62; slot++;
      ctx.globalAlpha=a; ctx.fillStyle='rgba(74,59,50,.92)'; rr(140,ty,440,52,26); ctx.fill();
      text(t2.msg, 360, ty+26, 24, '#fff8ee'); ctx.globalAlpha=1; } }
}
function drawSheet(title){
  ui.sheetAnim = clamp(ui.sheetAnim + 1/8, 0, 1);
  const ease = 1-Math.pow(1-ui.sheetAnim,3);
  ctx.fillStyle='rgba(50,40,35,'+(0.45*ease)+')'; ctx.fillRect(0,0,W,H);
  const bx=30, bw=W-60, bh=880;
  const by = H - bh*ease - 70*ease;
  ctx.fillStyle='#fff8ee'; rr(bx,by,bw,bh,36); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=4; ctx.stroke();
  ctx.fillStyle='#bfe8d8'; rr(bx+10,by+10,bw-20,64,26); ctx.fill();
  text(title, W/2, by+43, 32, '#3f6a58');
  ctx.fillStyle='#f5b8c9'; ctx.beginPath(); ctx.arc(bx+bw-28,by-22,26,0,7); ctx.fill();
  ctx.strokeStyle='#b95d78'; ctx.lineWidth=3; ctx.stroke();
  text('×', bx+bw-28, by-20, 34, '#7a2e44');
  return {bx,bw,by,bh};
}
function drawShop(){
  const {bx,bw,by} = drawSheet('محل العيلة');
  text('كوينزك: '+fmt(st.coins), W/2, by+96, 24, '#7a5a1a');
  SHOP.forEach((it,i)=>{ const iy=by+120+i*128;
    const owned = it.once && st.owned[it.id];
    ctx.fillStyle=owned?'#e8e0d2':'#fdf3e3'; rr(bx+22,iy,bw-44,116,22); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=3; ctx.stroke();
    if (it.kind){ const im=IMG[it.kind]; if(im) ctx.drawImage(im, bx+bw-122, iy+8, 100, 100); }
    else if (it.id==='flowers'){ ctx.fillStyle='#f5b8c9'; for(let f2=0;f2<3;f2++){ ctx.beginPath(); ctx.arc(bx+bw-90+f2*22-22, iy+58, 16,0,7); ctx.fill(); }
      ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(bx+bw-90,iy+58,10,0,7); ctx.fill(); }
    else if (it.id==='tree'){ ctx.strokeStyle='#7a5a3a'; ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(bx+bw-72,iy+96); ctx.lineTo(bx+bw-72,iy+50); ctx.stroke();
      ctx.fillStyle='#f5b8c9'; ctx.beginPath(); ctx.arc(bx+bw-72,iy+40,30,0,7); ctx.fill(); }
    else { gem(bx+bw-72, iy+58, 26); }
    text(it.t, bx+bw-150, iy+34, 30, '#4a3b32', 'right');
    text(it.desc, bx+bw-150, iy+68, 21, '#8a7566', 'right', 'normal');
    ctx.fillStyle = owned?'#c8bfae':'#f5c85e'; rr(bx+44, iy+62, 150, 40, 20); ctx.fill();
    text(owned?'عندك' : fmt(it.price)+' كوينز', bx+119, iy+83, 22, '#7a5a1a');
  });
}
function drawMember(){
  const m = ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheet(m.name);
  ctx.fillStyle=FRAMES[m.frame%FRAMES.length]; rr(W/2-130,by+100,260,260,30); ctx.fill();
  drawPortrait(m, W/2, by+230, 104, (m._blinkUntil||0)>NOW);
  text(KINDS[m.kind].label+' • '+an(m.age)+' سنة', W/2, by+396, 26, '#6a5546');
  text('الدخل: '+fmt(rateOf(m))+' كوينز/ث', W/2, by+436, 26, '#7a5a1a');
  for (let s=0;s<Math.min(m.lv,10);s++){ ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(W/2-(Math.min(m.lv,10)-1)*13+s*26, by+478, 10,0,7); ctx.fill(); ctx.strokeStyle='#c9962e'; ctx.lineWidth=2; ctx.stroke(); }
  const c = lvCost(m);
  ctx.fillStyle = st.coins>=c ? '#a9dfc0' : '#ddd5c5'; rr(bx+60, by+560, bw-120, 80, 26); ctx.fill();
  ctx.strokeStyle='rgba(90,110,80,.4)'; ctx.lineWidth=3; ctx.stroke();
  text('ارفع اللفل ('+fmt(c)+' كوينز)', W/2, by+601, 30, '#2e5a40');
  ctx.fillStyle='#cdb8ec'; rr(bx+60, by+660, bw-120, 80, 26); ctx.fill();
  ctx.strokeStyle='rgba(90,70,140,.4)'; ctx.lineWidth=3; ctx.stroke();
  text('زيّن الكارت', W/2, by+701, 30, '#4a3a78');
}
function drawCustom(){
  const m = ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheet('زيّن كارت '+m.name);
  ctx.fillStyle=FRAMES[m.frame%FRAMES.length]; rr(W/2-90,by+96,180,180,26); ctx.fill();
  drawPortrait(m, W/2, by+186, 74, (m._blinkUntil||0)>NOW);
  text('لون الإطار', bx+bw-60, by+320, 26, '#6a5546', 'right');
  FRAMES.forEach((c,i)=>{ const fx=bx+70+(i%3)*180, fy=by+350+Math.floor(i/3)*90;
    ctx.fillStyle=c; rr(fx,fy,160,70,18); ctx.fill();
    ctx.strokeStyle = m.frame===i?'#4a3b32':'rgba(120,90,70,.25)'; ctx.lineWidth=m.frame===i?5:2.5; ctx.stroke();
    text(FRAME_NAMES[i], fx+80, fy+36, 22, '#4a3b32'); });
  text('ملصق', bx+bw-60, by+600, 26, '#6a5546', 'right');
  STICKERS.forEach((s,i)=>{ const fx=bx+40+i*150;
    ctx.fillStyle = m.sticker===s?'#cdb8ec':'#f0e8d8'; rr(fx,by+630,140,64,18); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=2.5; ctx.stroke();
    text(STICKER_NAMES[s], fx+70, by+663, 22, '#4a3b32'); });
  ctx.fillStyle='#a9dfc0'; rr(bx+60, by+760, bw-120, 80, 26); ctx.fill();
  text('تمام', W/2, by+801, 30, '#2e5a40');
}
function drawSet(){
  const {bx,bw,by} = drawSheet('الإعدادات');
  text('عيلة القمر', W/2, by+110, 34, '#4a3b32');
  text('عدد الأفراد: '+an(st.members.length)+'   •   إجمالي الأصول: '+fmt(st.coins+st.spent), W/2, by+150, 22, '#8a7566');
  text('الموسيقى', bx+bw-60, by+212, 24, '#6a5546', 'right');
  ctx.fillStyle='#e8dfcd'; rr(bx+120, by+200, bw-240, 24, 12); ctx.fill();
  ctx.fillStyle='#8ed7f5'; rr(bx+120, by+200, (bw-240)*st.snd.mus, 24, 12); ctx.fill();
  text('المؤثرات', bx+bw-60, by+332, 24, '#6a5546', 'right');
  ctx.fillStyle='#e8dfcd'; rr(bx+120, by+320, bw-240, 24, 12); ctx.fill();
  ctx.fillStyle='#f5b8c9'; rr(bx+120, by+320, (bw-240)*st.snd.sfx, 24, 12); ctx.fill();
  ctx.fillStyle = st.snd.on?'#a9dfc0':'#ddd5c5'; rr(bx+60, by+420, bw-120, 80, 26); ctx.fill();
  text(st.snd.on?'الصوت شغال':'الصوت مقفول', W/2, by+461, 28, '#2e5a40');
  text('اللعبة بتتحفظ لوحدها', W/2, by+560, 22, '#a08a76', 'center', 'normal');
}
function draw(){
  drawBg();
  drawTree();
  drawParts();
  drawHud();
  if (ui.sheet==='shop') drawShop();
  else if (ui.sheet==='member') drawMember();
  else if (ui.sheet==='custom') drawCustom();
  else if (ui.sheet==='set') drawSet();
}

/* ---------- tick ---------- */
function clearFx(){ parts.length = 0; toasts.length = 0; }
let last = 0, coinT = 0, saveT = 0;
function tick(ts){
  requestAnimationFrame(tick);
  const t = ts/1000;
  const dt = clamp(t - last, 0, .1); last = t; NOW = t;
  if (!st) return;
  const gain = totalRate()*dt;
  st.coins += gain; st.earned += gain;
  coinT += dt;
  if (coinT > 1.1 && st.members.length){ coinT = 0;
    const i = Math.floor(Math.random()*st.members.length);
    const p = memberPos(i); coinFly(p.x+rnd(-30,30), p.y-60); sfx('coin'); }
  st.dayT += dt;
  if (st.dayT > 120){ st.dayT = 0; st.day++; toast('يوم جديد في عيلة القمر ('+an(st.day)+')'); }
  st.members.forEach(m=>{ m.ageT=(m.ageT||0)+dt;
    if (m.ageT>90){ m.ageT=0; m.age++; st.coins+=50; st.earned+=50; toast('عيد ميلاد '+m.name+'! +٥٠'); sfx('gift'); }
    if (!m._nextBlink || t>m._nextBlink){ m._blinkUntil = t+.13; m._nextBlink = t+rnd(2.2,4.6); } });
  saveT += dt; if (saveT>5){ saveT=0; save(); }
  draw();
}

/* ---------- boot ---------- */
function start(){
  load();
  const away = clamp((Date.now()-(st.lastTs||Date.now()))/1000, 0, 8*3600);
  if (away > 60){ const g2 = Math.floor(totalRate()*away*.5); if (g2>0){ st.coins+=g2; st.earned+=g2; setTimeout(()=>toast('العيلة جمعت '+fmt(g2)+' وانتي بعيد'), 600); } }
  SND.on = st.snd.on; SND.mus = st.snd.mus; SND.sfx = st.snd.sfx;
  window.__fam = { get st(){return st;}, SHOP, buyItem, levelUp, claimGift, openSheet, memberPos, totalRate, save, toast, clearFx,
    set coins(v){st.coins=v;}, ui };
  requestAnimationFrame(tick);
  setInterval(save, 15000);
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden) save(); });
}
loadAssets(start);
