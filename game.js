'use strict';
/* عيلة القمر v1.5.1 - generations, ageing, decisions, wealth, village. Original game, original art. */
const GAME_VER = '1.18.0';
const W = 720, H = 1280;
const cv = document.getElementById('g');
const ctx = cv.getContext('2d');

/* ---------- helpers ---------- */
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const an = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
const ARD = '٠١٢٣٤٥٦٧٨٩';
const arDigits = v => String(v).replace(/[0-9]/g, d => ARD[+d]);
const dec = v => arDigits(String(v).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,''));
const fmt = n => { n = Math.floor(n);
  if (n >= 999500000) return arDigits((n/1e9).toFixed(1).replace(/\.0$/,'')).replace('.','٫')+' مليار';
  if (n >= 1e6) return arDigits((n/1e6).toFixed(1).replace(/\.0$/,'')).replace('.','٫')+' مليون';
  if (n >= 1e5) return arDigits(Math.round(n/1e3))+' ألف';
  return arDigits(String(n));
};
const rnd = (a,b)=>a+Math.random()*(b-a);
const pick = a => a[Math.floor(Math.random()*a.length)];
let NOW = 0;

/* ---------- audio ---------- */
const SND = { ctx:null, master:null, musGain:null, sfxGain:null, on:true, mus:.5, sfx:.7 };
function sndInit(){ if (SND.ctx) return true; const A = window.AudioContext||window.webkitAudioContext; if(!A) return false;
  try { SND.ctx = new A(); SND.master = SND.ctx.createGain(); SND.master.gain.value = SND.on?1:0; SND.master.connect(SND.ctx.destination);
    SND.musGain = SND.ctx.createGain(); SND.musGain.gain.value = SND.mus*.16; SND.musGain.connect(SND.master);
    SND.sfxGain = SND.ctx.createGain(); SND.sfxGain.gain.value = SND.sfx*.9; SND.sfxGain.connect(SND.master);
    musicStart(); return true; } catch(e){ return false; } }
function tone(f, dur, type, vol, t0, dest){ if(!SND.ctx) return; const o=SND.ctx.createOscillator(), g=SND.ctx.createGain();
  o.type=type||'sine'; o.frequency.value=f; const t=(t0||SND.ctx.currentTime);
  g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol||.2,t+.015); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); g.connect(dest||SND.sfxGain); o.start(t); o.stop(t+dur+.05); }
function sfx(n){ if(!SND.ctx||!SND.on) return; const t=SND.ctx.currentTime;
  if(n==='tap') tone(620,.07,'triangle',.14,t);
  else if(n==='coin'){ tone(880,.09,'sine',.14,t); tone(1320,.12,'sine',.10,t+.05); }
  else if(n==='buy'){ [523,659,784].forEach((f,i)=>tone(f,.12,'triangle',.15,t+i*.07)); }
  else if(n==='level'){ [659,784,988,1319].forEach((f,i)=>tone(f,.14,'sine',.14,t+i*.06)); }
  else if(n==='pop'){ tone(392,.08,'square',.06,t); tone(523,.1,'square',.05,t+.06); }
  else if(n==='sad'){ tone(330,.18,'sine',.11,t); tone(262,.25,'sine',.09,t+.14); }
  else if(n==='gift'){ [784,880,1047,1319,1568].forEach((f,i)=>tone(f,.13,'triangle',.12,t+i*.06)); }
  else if(n==='wed'){ [523,659,784,1047,1319].forEach((f,i)=>tone(f,.18,'triangle',.13,t+i*.09)); }
  else if(n==='baby'){ [880,1047,1319].forEach((f,i)=>tone(f,.16,'sine',.13,t+i*.1)); }
  else if(n==='age'){ [659,587].forEach((f,i)=>tone(f,.2,'sine',.09,t+i*.12)); } }
const MELODY = [523,587,659,784,880,784,659,587];
let musStep = 0;
function musicStart(){ if(!SND.ctx) return; setInterval(()=>{ if(!SND.on||!SND.ctx) return;
  const t=SND.ctx.currentTime; const f=MELODY[musStep%MELODY.length]; musStep++;
  tone(f,.5,'sine',.09,t,SND.musGain); tone(f/2,.6,'sine',.045,t,SND.musGain); }, 620); }

/* ---------- assets ---------- */
const IMG = {};
const IMGS = ['man','woman','boy','girl','babyboy','babygirl','teenboy','teengirl','man_mid','woman_mid','man_old','woman_old','man2','woman2'];
const ALLIMGS = [].concat.apply([], IMGS.map(k=>[k, k+'_blink']));
let bgImg = null, storyImg = null, loaded = 0, loadTotal = ALLIMGS.length + 2;
function loadAssets(done){
  const b = new Image(); b.onload = ()=>{bgImg=b; tick();}; b.onerror = tick; b.src = 'assets/bg.jpg';
  const s = new Image(); s.onload = ()=>{storyImg=s; tick();}; s.onerror = tick; s.src = 'assets/story_bg.jpg';
  ALLIMGS.forEach(n=>{ const im=new Image(); im.onload=()=>{IMG[n]=im;tick();}; im.onerror=tick; im.src='assets/'+n+'.png'; });
  function tick(){ loaded++; if(loaded>=loadTotal) done(); }
}

/* ---------- data ---------- */
const AGE_SEC = 30;
const STAGES = [
  { id:'baby',  max:2,  label:'بيبي',  base:0 },
  { id:'child', max:12, label:'طفل',   base:1 },
  { id:'teen',  max:17, label:'مراهق', base:2 },
  { id:'adult', max:49, label:'شاب',   base:4 },
  { id:'mid',   max:67, label:'كبير',  base:5 },
  { id:'old',   max:200,label:'جد/جدة',base:3 },
];
const stageOf = age => STAGES.find(s=>age<=s.max) || STAGES[STAGES.length-1];
const JOBS = {
  cook:{ name:'طباخ', mult:1.25, happy:8, desc:'دخل حلو وحب في البيت' },
  eng:{ name:'مهندس', mult:1.7, happy:-5, desc:'أعلى دخل، بس تعب' },
  art:{ name:'فنان', mult:0.95, happy:14, desc:'دخل أقل وسعادة أعلى' },
  doc:{ name:'دكتور', mult:1.35, happy:10, desc:'يعالج العيلة والقرية' },
  pharm:{ name:'صيدلي', mult:1.3, happy:6, desc:'أدوية ونصايح للعيلة' },
  teach:{ name:'مدرس', mult:1.1, happy:10, desc:'بيعلّم العيال' },
  carp:{ name:'نجار', mult:1.3, happy:2, desc:'شغل إيد بدخل كويس' },
  tail:{ name:'خياط', mult:1.15, happy:6, desc:'هدوم حلوة للعيلة' },
  nurse:{ name:'ممرض', mult:1.15, happy:10, desc:'حنين وبيرعى الكل' },
  barber:{ name:'حلاق', mult:1.05, happy:8, desc:'قعدة وضحك وزباين' },
  shop:{ name:'بقال', mult:1.2, happy:4, desc:'دكانة الحي' },
  farmer:{ name:'مزارع', mult:1.1, happy:6, desc:'أرض وخير' },
  driver:{ name:'سائق', mult:1.2, happy:0, desc:'طول اليوم في الطريق' },
  acct:{ name:'محاسب', mult:1.45, happy:-3, desc:'أرقام ودخل ثابت' },
  baker:{ name:'خباز', mult:1.25, happy:6, desc:'عيش سخن كل يوم' },
};
const FRAMES = ['#f5b8c9','#a9c8ef','#a9dfc0','#f5dfa8','#cdb8ec','#f5efa8'];
const FRAME_NAMES = ['وردي','أزرق','نعناعي','عسلي','موف','أصفر'];
const STICKERS = ['none','glasses','crown','bow'];
const STICKER_NAMES = { none:'بدون', glasses:'نظارة', crown:'تاج', bow:'فيونكة' };
const BOY_NAMES = ['سليم','يوسف','حمزة','زين','آدم','مالك','عمر','ياسين','خالد','إبراهيم','إسماعيل','أنس','بلال','تامر','جاسر','حازم','رامي','زياد','سيف','شادي','صلاح','طه','عادل','عاصم','عبدالله','علي','فارس','فادي','فريد','قيس','كريم','لؤي','ماجد','محمد','محمود','مروان','مصطفى','معاذ','منير','مهدي','ناصر','نبيل','هاني','هشام','وائل','وليد','يحيى','يونس','أيمن','أسامة','إياد','باسل','بدر','جمال','حسام','حمدي','رضا','ريان','سعد','سامح','طارق','ضياء','عثمان','غسان','كمال','مراد','نادر','هيثم'];
const GIRL_NAMES = ['لينا','ملك','حبيبة','نور','سارة','جميلة','رنا','مريم','هدى','فاطمة','آية','أسماء','إيمان','أميرة','ياسمين','هبة','منى','سلمى','دعاء','ندى','نهى','رحمة','رودينا','روان','شيماء','صفاء','عائشة','عبير','علا','غادة','فرح','كوثر','لمياء','ليلى','مروة','مي','ميار','نجلاء','نرمين','هالة','هند','هاجر','وفاء','ولاء','يسرا','زينب','جنى','جودي','حنان','خلود','دينا','ريم','سماح','سمر','شهد','شروق','إسراء','بسمة','تسنيم','أروى','رغد','لجين','لارا','تالين','جيهان','نيرة','سهى','منال'];
const MAN_NAMES = ['كريم','طارق','حسن','مصطفى','أمين','شريف','عماد','حاتم','ربيع','سمير','صبري','فتحي','ممدوح','نصر','وجدي','ياسر','أشرف','إيهاب','بهاء','توفيق','رأفت','سعيد','عصام','فؤاد','لطفي','مجدي','نجيب','هلال'];
const WOMAN_NAMES = ['هبة','منى','ياسمين','رنا','سلمى','أميرة','سوسن','سعاد','نادية','ثريا','فاتن','كريمة','لبنى','مها','نجوى','هدير','وسام','سناء','أمل','عفاف','بثينة','داليا','غدير','ريهام','شاهندة'];
/* one-word names only: a name nobody in the family has yet */
function uniqueName(pool, mids, start, taken, used){
  const isFree = n => !taken.includes(n) && !(used && used[n]);
  const n0 = pool.length, st0 = ((start%n0)+n0)%n0;
  for (let i=0;i<n0;i++){ const n = pool[(st0+i)%n0]; if (isFree(n)) return n; }
  const all = [].concat(BOY_NAMES, GIRL_NAMES, MAN_NAMES, WOMAN_NAMES);
  for (let i=0;i<all.length;i++){ const n = all[(st0*7+i)%all.length]; if (isFree(n)) return n; }
  let k = 2; while (!isFree(pool[st0]+arDigits(String(k)))) k++;
  return pool[st0]+arDigits(String(k));
}
const TRAITS = ['بيحب الطبخ','ضحكته حلوة','بيحب الزرع','بيساعد في البيت','بيحب القعدة','شغوف بالرسم'];
const HOUSE = [
  { lv:1, name:'كوخ صغير', price:0 },
  { lv:2, name:'بيت العيلة', price:1200 },
  { lv:3, name:'بيت كبير', price:4000 },
  { lv:4, name:'فيلا القمر', price:12000 },
  { lv:5, name:'قصر العيلة', price:30000 },
];
const DECOR = [
  { id:'flowers',  name:'جنينة ورد', price:250,  desc:'ورد بيفرح العيلة' },
  { id:'tree',     name:'شجرة كرز',  price:600,  desc:'شجرة بتظلل الحوش' },
  { id:'lanterns', name:'فوانيس',    price:900,  desc:'بتنوّر الحوش بالليل' },
  { id:'swing',    name:'مرجيحة',    price:1200, desc:'للعيال يلعبوا فيها' },
  { id:'fountain', name:'نافورة',    price:1500, desc:'بتزيّن الحوش بصوت الماية' },
];
const VILLAGE = [
  { id:'farm',     name:'مزرعة',      price:1800,  rate:6,  happy:2,  desc:'خضار وفاكهة للعيلة',      color:'#a9dfc0', jobs:['farmer','eng','driver'], need:2 },
  { id:'bakery',   name:'مخبز',       price:2600,  rate:9,  happy:3,  desc:'عيش وحلويات بتتباع',      color:'#f5d9a8', jobs:['baker','cook'], need:2 },
  { id:'school',   name:'مدرسة',      price:3600,  rate:8,  happy:5,  desc:'العيال بيتعلموا فيها',    color:'#bcd8f5', jobs:['teach','art'], need:3 },
  { id:'clinic',   name:'عيادة',      price:4200,  rate:7,  happy:7,  desc:'العيلة بتتعافى بسرعة',    color:'#f5c1c1', jobs:['doc','pharm','nurse'], need:2 },
  { id:'workshop', name:'ورشة',       price:5200,  rate:13, happy:2,  desc:'تصليح ونجارة بدخل حلو',   color:'#d8c7a8', jobs:['carp','eng','tail'], need:2 },
  { id:'cafe',     name:'قهوة',       price:6400,  rate:15, happy:5,  desc:'أشهر قهوة في القرية',     color:'#e2c9a6', jobs:['cook','barber','shop'], need:3 },
  { id:'library',  name:'مكتبة',      price:7800,  rate:14, happy:7,  desc:'كتب وحكايات للعيال',      color:'#cbd3ea', jobs:['teach','acct'], need:2 },
  { id:'tower',    name:'برج القمر',  price:14000, rate:30, happy:10, desc:'أعلى حاجة في القرية',     color:'#c9b6e4', jobs:['eng','acct'], need:2 },
];
const CHAR_SHOP = [
  { id:'chef',   name:'فتحي',   desc:'طباخ مشهور ينضم للعيلة', price:5, cur:'gems',   job:'cook', gender:'m' },
  { id:'artist', name:'نبيل', desc:'فنان بيجيب حب وفرح',     price:3, cur:'crowns', job:'art',  gender:'m' },
  { id:'nurse',  name:'سعاد',  desc:'ممرضة حنينة تنضم للعيلة', price:6, cur:'gems',   job:'cook', gender:'f' },
];
const STORY = [
  { id:'s0', title:'البداية', trig:st=>true, reward:{crowns:1,xp:5},
    lines:[ ['سامي','يلا نبدأ عيلة صغيرة في البيت ده'], ['دينا','وأول حاجة: بيبي يجي يملأ البيت'], ['سامي','وأنا هشتغل وأجمع، وانتي ترتبي كل حاجة'] ] },
  { id:'s1', title:'أول بيبي', trig:st=>st.members.length>=3, reward:{crowns:2,xp:10},
    lines:[ ['دينا','شوف البيبي! شكله زي القمر'], ['سامي','ربنا يخليه، البيت بقى فيه حياة'], ['دينا','هنكبره ونعلّمه كل حاجة'] ] },
  { id:'s2', title:'فرح في العيلة', trig:st=>st.couples.some(c=>c.gen>=1), reward:{crowns:3,xp:15},
    lines:[ ['سامي','النهاردة فرح! ابننا اختار شريك حياته'], ['دينا','دموعي بتنزل من الفرحة'], ['سامي','العيلة بتكبر يا دينا'] ] },
  { id:'s3', title:'بيت أكبر', trig:st=>st.houseLv>=2, reward:{crowns:3,xp:15},
    lines:[ ['دينا','البيت بقى صغير على العيلة'], ['سامي','خلاص، وسّعنا وبنينا أوض جديدة'], ['دينا','كل واحد بقى ليه مكان'] ] },
  { id:'s4', title:'ثلاث أجيال', trig:st=>maxGen()>=2, reward:{crowns:5,xp:30},
    lines:[ ['سامي','بص على الشجرة، تلات أجيال تحت سقف واحد'], ['دينا','من يوم ما كنا اتنين بس'], ['سامي','والعيلة لسه بتكبر'] ] },
  { id:'s5', title:'عيلة كبيرة', trig:st=>st.members.length>=8, reward:{crowns:5,xp:25},
    lines:[ ['دينا','البيت مليان ضحك'], ['سامي','وكل واحد فيه بيساعد'], ['دينا','ربنا يبارك في العيلة'] ] },
];
const TITLES = ['عيلة جديدة','عيلة بتكبر','عيلة معروفة','عيلة كبيرة','عيلة عريقة','عيلة أسطورية'];

/* ---------- state ---------- */
let st = null;
function defaultState(){
  return {
    v:2, coins:150, gems:3, crowns:0, xp:0, day:1, dayT:0, invested:0, village:{},
    members:[], couples:[], nextId:1, nextCouple:1,
    houseLv:1, owned:{}, daily:{date:'',claimed:false}, snd:{on:true,mus:.5,sfx:.7},
    story:{done:[]}, lastTs:Date.now(), debtDays:0, over:false, stats:{earned:0, dec:0},
  };
}
let resetting = false;
function save(){ if (resetting) return; try { st.lastTs = Date.now(); localStorage.setItem('moonfam_v2', JSON.stringify(st)); } catch(e){} }
function load(){ try { const s = localStorage.getItem('moonfam_v2'); if (s) { const d = JSON.parse(s); if (d && d.v===2) { st = d; normalize(); return; } } } catch(e){} st = defaultState(); seedFounders(); }
function normalize(){
  if(!st.snd) st.snd = {on:true,mus:.5,sfx:.7};
  if(!st.daily) st.daily = {date:'',claimed:false};
  if(!st.story) st.story = {done:[]};
  if(!st.stats) st.stats = {earned:0, dec:0};
  if(!st.treasures) st.treasures = [];
  if(!st.servants) st.servants = [];
  if(st.wishDay===undefined) st.wishDay = 0;
  if(st.guest===undefined) st.guest = null;
  if(st.debtDays===undefined) st.debtDays = 0;
  if(st.over===undefined) st.over = false;
  if(!st.couples) st.couples = [];
  if(!st.members || !st.members.length) seedFounders();
  fixNames();
  if (st.genRewarded===undefined) st.genRewarded = Math.max.apply(null, st.members.map(m=>m.gen));
  st.members.forEach(m=>{
    if (m.dead) return;
    if (!m.lifespan || m.lifespan < m.age){
      m.lifespan = m.age >= 88 ? m.age : Math.max(rollLifespan(m.age), m.age+2);
    }
  });
}
function fixNames(){
  const seen = {};
  st.members.forEach(m=>{
    let n = String(m.name||'').trim().split(/\s+/)[0].replace(/[٠-٩0-9]+$/,'');
    if (!n) n = m.gender==='f' ? 'نور' : 'سليم';
    if (seen[n]){
      const taken = st.members.map(x=>x.name).concat(Object.keys(seen));
      const pool = m.gender==='f' ? GIRL_NAMES : BOY_NAMES;
      n = uniqueName(pool, null, Math.floor(Math.random()*500), taken, seen);
    }
    seen[n] = 1; m.name = n;
  });
}
function rollLifespan(age){
  const r = 62 + Math.round((Math.random()+Math.random()+Math.random())/3*26);
  return Math.max(r, (age||0)+4);
}
const isDead = m => !!(m && m.dead);
const goneFromTree = m => !!(m && m.dead && ((st.day||0) - (m.diedDay||0)) >= 1);
const alive = () => st.members.filter(m=>!m.dead);
function die(m){
  if (!m || m.dead) return;
  m.dead = true; m.diedDay = st.day||0; m.grief = false; densN = -1;
  st.lastDeathDay = st.day||0;
  Object.keys(st.staff||{}).forEach(id=>{ if (st.staff[id].mgr===m.id) st.staff[id].mgr = null; });
  const p = pos[m.id] || {x:360,y:400};
  sparkle(p.x, p.y, 14); sfx('sad');
  toast('الله يرحم '+m.name+' ('+an(m.age)+' سنة)');
  const sp = m.spouseId ? byId(m.spouseId) : null;
  if (sp && !sp.dead){
    sp.grief = true; sp.preLife = sp.lifespan; sp.lifespan = sp.age + 1 + Math.round(Math.random());
    setTimeout(()=>toast(sp.name+' حزين على '+m.name), 1800);
  }
  save();
}
function checkDeaths(){
  const live = alive();
  const day = st.day||0;
  const cands = live.filter(m=>m.age>=m.lifespan).sort((a,b)=>b.age-a.age);
  for (const m of cands){
    const old = m.age >= 95;
    if (!old){
      if (live.length < 4) continue;
      if (day - (st.lastDeathDay===undefined?-9:st.lastDeathDay) < 3) continue;
      const kids = m.coupleId ? childrenOf(m.coupleId).filter(k=>!k.dead) : [];
      if (kids.some(k=>k.age<10)) continue;
    } else if (day - (st.lastDeathDay===undefined?-9:st.lastDeathDay) < 1) continue;
    die(m); return;
  }
}
function addMember(o){
  const m = Object.assign({ id:st.nextId++, gender:'m', variant:'a', name:'', age:0, lv:1, job:null, happy:70,
    skill: 40 + Math.round(rnd(0,18)), love: 52 + Math.round(rnd(0,16)),
    frame:0, sticker:'none', spouseId:null, coupleId:null, parentCouple:null, gen:0, bornT:NOW, ageT:0 }, o);
  if (m.frame === undefined || m.frame === null) m.frame = m.gender==='f'?0:1;
  if (!m.lifespan) m.lifespan = rollLifespan(m.age);
  st.members.push(m); return m;
}
function seedFounders(){
  st.members = []; st.couples = []; st.nextId = 1; st.nextCouple = 1;
  const a = addMember({ gender:'m', name:'سامي', age:34, frame:1, gen:0, job:'eng' });
  const b = addMember({ gender:'f', name:'دينا', age:31, frame:0, sticker:'bow', gen:0, job:'cook' });
  a.spouseId = b.id; b.spouseId = a.id;
  const c = { id:st.nextCouple++, a:a.id, b:b.id, gen:0 };
  st.couples.push(c); a.coupleId = c.id; b.coupleId = c.id;
}

/* ---------- lookups ---------- */
const byId = id => st.members.find(m=>m.id===id);
const coupleOf = m => st.couples.find(c=>c.id===m.coupleId);
const childrenOf = cid => st.members.filter(m=>m.parentCouple===cid);
const maxGen = () => st.members.reduce((a,m)=>Math.max(a,m.gen),0);
const portraitKey = m => {
  const s = stageOf(m.age).id;
  if (s==='baby') return m.gender==='f'?'babygirl':'babyboy';
  if (s==='child') return m.gender==='f'?'girl':'boy';
  if (s==='teen') return m.gender==='f'?'teengirl':'teenboy';
  if (s==='mid') return m.gender==='f'?'woman_mid':'man_mid';
  if (s==='old') return m.gender==='f'?'woman_old':'man_old';
  const base = m.gender==='f'?'woman':'man';
  return m.variant==='b' ? base+'2' : base;
};

/* ---------- economy ---------- */
function rateOf(m){
  if (m.dead) return 0;
  if (m.age < 18) return -(m.age < 3 ? 3 : (m.age < 12 ? 4 : 5));
  const stg = stageOf(m.age);
  let r = stg.base;
  if (m.job && JOBS[m.job]) {
    const j = JOBS[m.job];
    r *= (stg.id==='old') ? 1 + (j.mult-1)*0.5 : j.mult;
  }
  if (m.job && JOBS[m.job]){
    if (m.sector==='priv') r *= 1.12;
    if (m.field && FIELDS[m.field] && FIELDS[m.field].jobs.includes(m.job)) r *= 1.1;
  }
  if (m.eduMul) r *= (1 + m.eduMul);
  if (m.raise) r *= (1 + m.raise);
  if (hasTr('gold')) r *= 1.03;
  const dnow = st.day||0;
  if (m.awayUntil > dnow) return 0;
  if (m.sickUntil > dnow) r *= 0.5;
  r *= (1 + 0.5*(m.lv-1));
  r *= (0.80 + clamp(m.skill||50,0,100)/100*0.50);
  r *= (0.85 + clamp(m.happy,0,100)/100*0.30);
  return r * 1.6 * (m.grief ? 0.5 : 1);
}
const totalRate = () => st.members.reduce((s,m)=>s+rateOf(m),0) + villageRate();
const plotsCount = () => Object.keys(st.village||{}).reduce((n,k)=>n+(st.village[k]||0),0);
const upkeepDaily = () => {
  const raw = Math.round(600*(st.houseLv||1) + 180*alive().length + 450*plotsCount() + servantsWage());
  const cap = Math.round(totalRate()*150*0.70);
  return Math.max(80, Math.min(raw, Math.max(80, cap)));
};
const lvCost = m => Math.round(40 * Math.pow(1.65, m.lv-1));
const wealth = () => st.coins + st.invested;
const playerLv = () => 1 + Math.floor(st.xp/60);
const playerTitle = () => TITLES[Math.min(playerLv()-1, TITLES.length-1)];
function addXp(n){ st.xp += n; }
function houseNext(){ return HOUSE.find(h=>h.lv===st.houseLv+1) || null; }
function babyCost(cid){ const k = childrenOf(cid).length; return 350 + 150*k; }
function nextGoal(){
  const hn = houseNext();
  const decor = DECOR.find(d=>!st.owned[d.id]);
  const cands = [];
  if (decor) cands.push({ label:'ديكور: '+decor.name, price:decor.price });
  if (hn) cands.push({ label:hn.name, price:hn.price });
  cands.sort((a,b)=>a.price-b.price);
  return cands.find(c=>c.price>st.coins) || cands[0] || null;
}

function describe(m){
  const stg = stageOf(m.age).id;
  let base;
  if (stg==='baby') base = 'بيبي صغير بيلعب وبيضحك على طول';
  else if (stg==='child') base = 'طفل بيحب الحلويات واللعب في الحوش';
  else if (stg==='teen') base = 'مراهق بيحب أصحابه والموسيقى';
  else if (stg==='old') base = 'قعد في البيت بيحكي حكايات العيلة';
  else if (m.job==='eng') base = 'مهندس شاطر وبيسهر على راحة العيلة';
  else if (m.job==='cook') base = 'طباخ ماهر وأكل بيته حكاية';
  else if (m.job==='art') base = 'فنان بيحب الرسم والغنا وبيفرح البيت';
  else if (m.job && JOBS[m.job]) base = JOBS[m.job].name+' شاطر، '+JOBS[m.job].desc;
  else base = 'بيدور على شغل يناسبه';
  if (m.happy >= 75) base += '، ومبسوط';
  else if (m.happy < 50) base += '، وشكله زهقان';
  return base;
}

/* ---------- daily-life moments ---------- */
function momentOf(m){
  const stg = stageOf(m.age).id;
  if (stg==='baby') return pick(['بيضحك','بينام','عايز حضن','بيزن شوية']);
  if (stg==='child') return pick(['بيلعب في الحوش','بيذاكر','بيجري','بيحب الحلويات']);
  if (stg==='teen') return pick(['بيسمع أغاني','بيذاكر','قاعد مع صحابه','بيلعب كورة']);
  if (stg==='old') return pick(['بيحكي حكاية','بيشرب شاي','بيتفرج على العيلة']);
  if (m.job==='cook') return pick(['بيطبخ','بيجرب وصفة','بيجهّز الغدا']);
  if (m.job==='eng') return pick(['رايح الشغل','بيراجع شغل','بيرسم مخطط']);
  if (m.job==='art') return pick(['بيرسم','بيغني','بيشتغل على لوحة']);
  if (m.job && JOBS[m.job]) return pick(['في شغله','بيشتغل بهمة','بيجهّز لشغله']);
  return pick(['بيدور على شغل','بيقرا إعلانات','قاعد مع جيرانه']);
}
let moments = [];
function pickMoment(){
  if (!st || !st.members.length) return;
  moments = moments.filter(x=>NOW <= x.until && pos[x.id]);
  const shownIds = moments.map(x=>x.id);
  const shownGens = moments.map(x=>{ const m = byId(x.id); return m ? m.gen : -1; });
  let cands = st.members.filter(m=>!m.dead && pos[m.id] && !shownIds.includes(m.id) && !shownGens.includes(m.gen));
  if (!cands.length) cands = st.members.filter(m=>!m.dead && pos[m.id] && !shownIds.includes(m.id));
  if (!cands.length) return;
  const m = pick(cands);
  moments.push({ id:m.id, until: NOW + 6.6, text: momentOf(m), born: NOW });
  if (moments.length > 2) moments.shift();
}
function drawMoment(){
  moments.forEach(mo=>{
    if (!mo.id || NOW > mo.until) return;
    const m = byId(mo.id); if (!m) return;
    const p = pos[m.id]; if (!p) return;
    const card = cardOf(m.gen); const rs = rowScale[m.gen] || 1;
    const top = p.y - card.h*rs/2;
    const pop = clamp((NOW - mo.born)/0.22, 0, 1);
    const s2 = 0.7 + 0.3*pop;
    ctx.save(); ctx.translate(p.x, top - 8); ctx.scale(s2, s2);
    ctx.font = 'bold 15px "Segoe UI", Tahoma, Arial, sans-serif';
    const tw = Math.min(190, ctx.measureText(mo.text).width + 26);
    const bh = 34, byy = -bh - 10;
    ctx.fillStyle = 'rgba(90,70,55,.14)';
    rr(-tw/2+2, byy+3, tw, bh, 15); ctx.fill();
    ctx.fillStyle = '#fff4d9';
    rr(-tw/2, byy, tw, bh, 15); ctx.fill();
    ctx.strokeStyle = 'rgba(160,120,80,.62)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#fff4d9';
    ctx.beginPath(); ctx.moveTo(-7, byy+bh-1); ctx.lineTo(7, byy+bh-1); ctx.lineTo(0, byy+bh+9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(160,120,80,.62)'; ctx.beginPath(); ctx.moveTo(-7,byy+bh-1); ctx.lineTo(0,byy+bh+9); ctx.lineTo(7,byy+bh-1); ctx.stroke();
    fitText(mo.text, 0, byy+bh/2, 15, '#5a4a3a', 'center', tw-16);
    ctx.restore();
  });
}

/* ---------- effects ---------- */
const parts = [], toasts = [];
function coinFly(x,y){ parts.push({t:'coin',x,y,sx:x,sy:y,tx:640,ty:52,age:0,dur:.7}); }
function heartBurst(x,y,n){ n=n||7; for(let i=0;i<n;i++) parts.push({t:'heart',x:x+rnd(-30,30),y:y+rnd(-10,10),vx:rnd(-40,40),vy:rnd(-100,-40),age:0,dur:1.2}); }
function confetti(n){ n=n||46; for(let i=0;i<n;i++) parts.push({t:'conf',x:360+rnd(-160,160),y:520+rnd(-80,80),vx:rnd(-140,140),vy:rnd(-180,-40),rot:rnd(0,6),c:FRAMES[i%FRAMES.length],age:0,dur:1.6}); }
function sparkle(x,y,n){ n=n||10; for(let i=0;i<n;i++) parts.push({t:'star',x:x+rnd(-50,50),y:y+rnd(-60,40),age:0,dur:rnd(.5,.9)}); }
function toast(msg){ toasts.push({msg, age:0}); }
function clearFx(){ parts.length = 0; toasts.length = 0; }

/* ---------- layout ---------- */
const GEN_MARGIN = 116;
const TREE_TOP = 252, TREE_BOTTOM = 1058, ROW_GAP = 26;
const AREA = { x:16, y:246, w:W-32, h:1058-246 };
const view = { s:1, ox:0, oy:0 };
const cam = { k:1, dx:0, dy:0 };
const CARD = [{w:152,h:182},{w:136,h:164},{w:122,h:148},{w:110,h:134},{w:100,h:122}];
const ROWY = [300, 512, 716, 906, 1076];
const SLOT = [170, 150, 134, 122, 112];
const cardOf = g => {
  const c = CARD[Math.min(g, CARD.length-1)];
  const d = density();
  if (d>=1){ const f = d>=2 ? 0.86 : 0.95; const w = c.w*f; return {w, h: Math.round(w*1.08)}; }
  return {w:c.w, h:c.h+18};
};
const MINSC = () => (density()>=1 ? 0.95 : 0.62);
const rowGap = () => (density()>=2 ? 18 : ROW_GAP);
let pos = {};
let rowScale = {};
function layout(){
  pos = {}; rowScale = {};
  const present = st.members.filter(m=>!goneFromTree(m));
  const live = {}; present.forEach(m=>{ live[m.id] = m; });
  const units = [], byCouple = {};
  present.forEach(m=>{
    const cid = m.coupleId;
    if (cid && st.couples.some(c=>c.id===cid)){
      let u = byCouple[cid];
      if (!u){ u = { coupleId:cid, ids:[], gen:m.gen, children:[] }; byCouple[cid]=u; units.push(u); }
      u.ids.push(m.id); u.gen = Math.min(u.gen, m.gen);
    } else {
      units.push({ coupleId:null, ids:[m.id], gen:m.gen, children:[] });
    }
  });
  units.forEach(u=>u.ids.sort((x,y)=>x-y));
  const roots = [];
  units.forEach(u=>{
    const blood = u.ids.map(id=>live[id]).find(x=>x && x.parentCouple);
    const p = blood ? units.find(x=>x.coupleId===blood.parentCouple) : null;
    if (p && p!==u) p.children.push(u); else roots.push(u);
  });
  const ord = u=>u.ids[0];
  roots.sort((a2,b2)=>ord(a2)-ord(b2));
  units.forEach(u=>u.children.sort((a2,b2)=>ord(a2)-ord(b2)));
  const dens = density();
  const GAPX = dens>=2 ? 14 : 18;
  const VGAP = dens>=2 ? 24 : 30;
  const LIM = W - 46 - GEN_MARGIN;
  const cardH = g => cardOf(g).h;
  const unitW = u => { const c = cardOf(u.gen); return u.ids.length>1 ? c.w*2 + 14 : c.w; };
  function measure(u){
    u.cw = unitW(u);
    if (!u.children.length){ u.w = u.cw; u.rows = null; return u.w; }
    u.children.forEach(c=>{ measure(c); });
    u.rows = [u.children];
    u.w = Math.max(u.cw, u.children.reduce((s2,c,i)=>s2+c.w+(i?GAPX:0),0));
    return u.w;
  }
  function place(u, left, top){
    const ch = cardH(u.gen);
    u.rt = top; u.y = top + ch/2;
    if (!u.children.length){ u.cx = left + u.w/2; u.h = ch; return u.h; }
    let y = top + ch + VGAP;
    u.rows.forEach(row=>{
      const rw = row.reduce((s2,c,i)=>s2+c.w+(i?GAPX:0),0);
      let x = left + (u.w - rw)/2;
      let rh = 0;
      row.forEach(c=>{ const hh = place(c, x, y); rh = Math.max(rh, hh); x += c.w + GAPX; });
      y += rh + VGAP;
    });
    u.h = y - VGAP - top;
    let mn = 1e9, mx = -1e9;
    u.children.forEach(c=>{ mn = Math.min(mn, c.cx); mx = Math.max(mx, c.cx); });
    u.cx = (mn + mx)/2;
    return u.h;
  }
  let curX = 0;
  roots.forEach(r=>{ measure(r); place(r, curX, TREE_TOP); curX += r.w + GAPX*2; });
  units.forEach(u=>{
    const c = cardOf(u.gen);
    if (u.ids.length>1){
      const dx = (c.w + 14)/2;
      pos[u.ids[0]] = { x:u.cx-dx, y:u.y, rt:u.rt };
      pos[u.ids[1]] = { x:u.cx+dx, y:u.y, rt:u.rt };
      u.ids.slice(2).forEach(id=>{ pos[id] = { x:u.cx, y:u.y, rt:u.rt }; });
    } else pos[u.ids[0]] = { x:u.cx, y:u.y, rt:u.rt };
    rowScale[u.gen] = 1;
  });
  let minX=1e9, maxX=-1e9, minY=1e9, maxY=-1e9;
  st.members.forEach(m=>{ const p = pos[m.id]; if (!p) return;
    const c = cardOf(m.gen);
    minX = Math.min(minX, p.x-c.w/2); maxX = Math.max(maxX, p.x+c.w/2);
    minY = Math.min(minY, p.y-c.h/2); maxY = Math.max(maxY, p.y+c.h/2);
  });
  if (minX > maxX){ minX = 0; maxX = W; minY = 0; maxY = H; }
  const lbMinX = minX - GEN_MARGIN;
  view.minX = minX;
  const bw = Math.max(1, maxX-lbMinX), bh = Math.max(1, maxY-minY);
  minX = lbMinX;
  const fitS = Math.min(1.15, (AREA.w-34)/bw, (AREA.h-20)/bh);
  const MINV = density()>=1 ? 1.18 : 1.0;
  const fitH = (AREA.h-24)/bh;
  view.s = clamp(Math.min(Math.max(fitS, Math.min(MINV, 1.18)), fitH)*cam.k, 0.2, 4);
  view.overX = (bw*view.s > AREA.w + 2);
  view.overY = (bh*view.s > AREA.h + 2);
  const cw2 = bw*view.s, ch2 = bh*view.s;
  let ox = AREA.x + (AREA.w-cw2)/2 - minX*view.s;
  let oy = AREA.y + (AREA.h-ch2)/2 - minY*view.s;
  let L = ox + cam.dx;
  L = (cw2 <= AREA.w) ? AREA.x + (AREA.w-cw2)/2 - minX*view.s
    : clamp(L, AREA.x+AREA.w-maxX*view.s-8, AREA.x-minX*view.s+8);
  let T = oy + cam.dy;
  T = (ch2 <= AREA.h) ? AREA.y + (AREA.h-ch2)/2 - minY*view.s
    : clamp(T, AREA.y+AREA.h-maxY*view.s-10, AREA.y-minY*view.s+8);
  cam.dx = L - ox; cam.dy = T - oy;
  view.ox = ox + cam.dx; view.oy = oy + cam.dy;
  return pos;
}

function zoomAt(f, mx, my){
  const s0 = view.s || 1, ox0 = view.ox || 0, oy0 = view.oy || 0;
  const wx = (mx - ox0)/s0, wy = (my - oy0)/s0;
  cam.k = clamp(cam.k*f, 0.7, 4);
  layout();
  cam.dx += mx - (view.ox + wx*view.s);
  cam.dy += my - (view.oy + wy*view.s);
  layout();
}

/* ---------- ui ---------- */
const ui = { sheet:null, sel:null, sheetAnim:0, tab:'tree', cands:null, nameCands:null, namePool:0,
  jobFor:null, storyId:null, storyLine:0, custTab:'frame', notified:{}, candCouple:null, babyGender:'m' };
const hit = { legacy:null, cards:[], tabs:[], gift:null, rows:[], close:null };

/* ---------- actions ---------- */
function openSheet(s){ ui.sheet = s; ui.sheetAnim = 0; sfx('tap'); }
function closeSheet(){ ui.sheet = null; ui.sel = null; sfx('tap'); }

function levelUp(m){
  const c = lvCost(m);
  if (st.coins < c){ sfx('sad'); toast('محتاجة '+fmt(c)+' كوينز'); return; }
  st.coins -= c; m.lv++; m.happy = clamp(m.happy+6, 0, 100);
  m.skill = clamp((m.skill||50)+6, 0, 100); m.love = clamp((m.love||50)+3, 0, 100);
  const p = pos[m.id] || {x:360,y:400};
  heartBurst(p.x, p.y-40); sfx('level'); toast(m.name+' بقى لفل '+an(m.lv)); addXp(4); save();
}
function setJob(m, key){
  const j = JOBS[key]; if (!j) return;
  if (m.job && m.job !== key && st.coins < 200){ sfx('sad'); toast('تغيير الشغل بـ ٢٠٠ كوينز'); return; }
  if (m.job && m.job !== key){ st.coins -= 200; }
  m.job = key; m.happy = clamp(m.happy + j.happy, 0, 100);
  if (key==='eng') m.skill = clamp((m.skill||50)+8, 0, 100);
  else if (key==='art') m.love = clamp((m.love||50)+10, 0, 100);
  else { m.skill = clamp((m.skill||50)+4, 0, 100); m.love = clamp((m.love||50)+4, 0, 100); }
  sfx('buy'); toast(m.name+' بقى '+j.name); addXp(3);
  const p = pos[m.id] || {x:360,y:400}; sparkle(p.x, p.y);
  ui.sheet = 'member'; save();
}
function candidateList(m){
  const opposite = m.gender==='f' ? 'm' : 'f';
  const pool = opposite==='m' ? MAN_NAMES : WOMAN_NAMES;
  const taken = st.members.map(x=>x.name);
  const out = [];
  const usedNames = {};
  const jobKeys = Object.keys(JOBS);
  for (let i=0;i<3;i++){
    const name = uniqueName(pool, null, Math.floor(Math.random()*500) + i*17, taken, usedNames);
    usedNames[name] = 1;
    const ages = [clamp(m.age-4,18,58), clamp(m.age+2,18,60), clamp(m.age+10,20,64)];
    out.push({ name, gender:opposite, age: ages[i%3], variant: ['b','a','b'][i%3], frame: [0,1,0][i%3], sticker: ['none','glasses','none'][i%3],
      job: null, trait: pick(TRAITS) });
  }
  return out;
}
function openPartner(m){ ui.sel = m; ui.cands = candidateList(m); openSheet('partner'); }
function marry(m, cand){
  const sp = addMember({ gender:cand.gender, variant:cand.variant||'b', name:(st.members.some(x=>x.name===cand.name) ? uniqueName(cand.gender==='f'?WOMAN_NAMES:MAN_NAMES, null, Math.floor(Math.random()*500), st.members.map(x=>x.name), null) : cand.name), age:cand.age, job:cand.job, sticker:cand.sticker||'none',
    gen:m.gen, happy:75, frame: cand.frame!==undefined ? cand.frame : (cand.gender==='f'?0:1) });
  const widowed = isWidow(m);
  if (widowed){ m.grief = false; if (m.preLife) m.lifespan = Math.max(m.preLife, m.age+4); m.preLife = null; }
  m.spouseId = sp.id; sp.spouseId = m.id;
  let c = widowed ? null : st.couples.find(c=>c.id===m.coupleId);
  if (c && (c.a===m.id || c.b===m.id)){
    sp.coupleId = c.id;
  } else {
    c = { id:st.nextCouple++, a:m.id, b:sp.id, gen:m.gen };
    st.couples.push(c); m.coupleId = c.id; sp.coupleId = c.id;
  }
  m.happy = clamp(m.happy+12,0,100); sp.happy = clamp(sp.happy+12,0,100);
  m.love = clamp((m.love||50)+12,0,100); sp.love = clamp((sp.love||50)+12,0,100);
  confetti(50); heartBurst(360, 480, 12); sfx('wed');
  toast('فرح! '+m.name+' اتجوز '+sp.name); addXp(10);
  ui.sheet = 'member'; ui.sel = m; save();
  if (!st.over && m.age>=18 && m.coupleId && !childrenOf(m.coupleId).length){
    addPending('babyq', m, { cid: m.coupleId });
  }
}
function trainCost(m, key){ const v = key==='skill' ? (m.skill||50) : (m.love||50); return Math.round(60 + v*5); }
function train(m, key){
  const c = trainCost(m, key);
  if (st.coins < c){ sfx('sad'); toast('محتاجة '+fmt(c)+' كوينز'); return; }
  st.coins -= c;
  if (key==='skill'){ m.skill = clamp((m.skill||50)+7, 0, 100); m.happy = clamp(m.happy+1, 0, 100); }
  else { m.love = clamp((m.love||50)+7, 0, 100); m.happy = clamp(m.happy+3, 0, 100); }
  sfx('pop'); addXp(2); save();
  toast(key==='skill' ? 'مهارة '+m.name+' زادت' : 'حب '+m.name+' زاد');
}
function babyNameCands(gender){
  const pool = gender==='m' ? BOY_NAMES : GIRL_NAMES;
  const mids = null;
  const taken = st.members.map(x=>x.name);
  const used = {}, out = [];
  let k = 0;
  while (out.length < 3 && k < 40){
    const n = uniqueName(pool, mids, ui.namePool + k, taken, used);
    if (!used[n]){ used[n] = 1; out.push(n); }
    k++;
  }
  return out;
}
function nextBabyGender(coupleId){
  const kids = st.members.filter(m=>m.parentCouple);
  const boys = kids.filter(m=>m.gender!=='f').length;
  const girls = kids.filter(m=>m.gender==='f').length;
  const r = Math.random();
  if (girls >= boys+1) return r < 0.72 ? 'm' : 'f';
  if (boys >= girls+1) return r < 0.72 ? 'f' : 'm';
  return r < 0.5 ? 'm' : 'f';
}
function babyBlock(coupleId){
  const c = st.couples.find(x=>x.id===coupleId); if (!c) return null;
  const w = [byId(c.a), byId(c.b)].find(x=>x && x.gender==='f');
  if (w && !w.dead && w.age >= 50) return w.name+' عدّت ٥٠ سنة، مينفعش تخلف تاني';
  return null;
}
/* ---------- decisions ---------- */
const FIELDS = {
  health:{ name:'الصحة', jobs:['doc','pharm','nurse'] },
  edu:{ name:'التعليم', jobs:['teach'] },
  food:{ name:'الأكل', jobs:['cook','baker','shop','farmer'] },
  craft:{ name:'الصنعة والطريق', jobs:['carp','tail','barber','driver'] },
  biz:{ name:'الهندسة والحسابات', jobs:['eng','acct'] },
  art:{ name:'الفن', jobs:['art'] },
};
const ROLES = [
  {id:'cook',     name:'طباخة',  wage:110, eff:'سعادة العيلة +٣ كل يوم',      c1:'#f5a24a', c2:'#b06a1e'},
  {id:'maid',     name:'خدامة',  wage:90,  eff:'سعادة +٢ كل يوم',            c1:'#8ed7f5', c2:'#3f88ad'},
  {id:'nanny',    name:'مربية',  wage:140, eff:'مهارة الولاد +١ كل يوم',      c1:'#c9a6ea', c2:'#6a56a0'},
  {id:'gardener', name:'جنينة',  wage:70,  eff:'سعادة +١ ودخل +١٪',          c1:'#8ecf7a', c2:'#3f7a30'},
];
const GUEST_KINDS = ['قريبة من بعيد','جار','صاحب قديم','تاجر من السوق'];
const maxServants = () => (st.houseLv||1) + 1;
function memberStatus(m){
  if (!m) return null;
  if (m.dead) return { txt:'متوفي', c1:'#e8e4ea', c2:'#9a94a0', c3:'#5a5a6a' };
  const sp = m.spouseId ? byId(m.spouseId) : null;
  if (sp && !sp.dead) return { txt: m.gender==='f' ? 'متجوزة' : 'متجوز', c1:'#eaf7ee', c2:'#3f7a30', c3:'#2c5220' };
  if (sp) return { txt: m.gender==='f' ? 'أرملة' : 'أرمل', c1:'#f3eefc', c2:'#6a56a0', c3:'#4a3a78' };
  if ((m.age||0) >= 18) return { txt: m.gender==='f' ? 'عزباء' : 'أعزب', c1:'#e8f6fb', c2:'#3f88ad', c3:'#2e6a8a' };
  return null;
}
function statusSuffix(m){
  const s2 = memberStatus(m);
  return s2 ? ' · '+s2.txt : '';
}
const servantsWage = () => (st.servants||[]).reduce((n,v)=>n+v.wage, 0);
const hasServant = id => (st.servants||[]).some(v=>v.role===id);
function hireServant(roleId){
  const r = ROLES.find(x=>x.id===roleId); if (!r) return;
  if (!st.servants) st.servants = [];
  if (hasServant(roleId)){ toast('موظّف عندك خلاص'); return; }
  if (st.servants.length >= maxServants()){ toast('البيت مش كبير كفاية، طوّر البيت الأول'); return; }
  const cost = r.wage*2;
  if (st.coins < cost){ sfx('sad'); toast('محتاجة '+fmt(cost)+' كوينز'); return; }
  st.coins -= cost;
  st.servants.push({ role:roleId, wage:r.wage, day:st.day||0 });
  sfx('gift'); toast(r.name+' اشتغلت في البيت');
  save();
}
function fireServant(roleId){
  if (!st.servants) return;
  const i = st.servants.findIndex(v=>v.role===roleId);
  if (i < 0) return;
  const r = ROLES.find(x=>x.id===roleId);
  st.servants.splice(i,1);
  toast((r?r.name:'الخدمة')+' سابت البيت');
  save();
}
function makeWish(kind){
  if ((st.wishDay||0) === (st.day||0)){ toast('شجرة الأمنيات مستنية بكرة'); return; }
  const W = { health:{cost:400, label:'صحة'}, baraka:{cost:300, label:'بركة'}, luck:{cost:600, label:'حظ'} };
  const w = W[kind]; if (!w) return;
  if (st.coins < w.cost){ sfx('sad'); toast('محتاجة '+fmt(w.cost)+' كوينز'); return; }
  st.coins -= w.cost;
  st.wishDay = st.day||0;
  if (kind==='health'){ alive().forEach(m=>{ m.happy = clamp(m.happy+10,0,100); }); toast('أمنية الصحة: العيلة كلها مبسوطة'); }
  else if (kind==='baraka'){ st.coins += 900; toast('أمنية البركة: ٩٠٠ كوينز'); }
  else { st.gems = (st.gems||0)+1; toast('أمنية الحظ: ألماسة'); }
  sfx('gift'); save();
}
function hostGuest(){
  const g = st.guest; if (!g) return;
  if (st.coins < 200){ sfx('sad'); toast('محتاجة ٢٠٠ كوينز للعزومة'); return; }
  st.coins -= 200;
  alive().forEach(m=>{ m.happy = clamp(m.happy+6,0,100); });
  let extra = '';
  if (Math.random() < 0.35){ st.gems = (st.gems||0)+1; extra = ' وهداك ألماسة'; }
  st.guest = null; sfx('gift');
  toast('استضفت '+g.name+' وعزمته'+extra);
  save();
}
function declineGuest(){
  if (!st.guest) return;
  const g = st.guest; st.guest = null;
  alive().forEach(m=>{ m.happy = clamp(m.happy-2,0,100); });
  toast('اعتذرت لـ'+g.name+' ومشي');
  save();
}
const TREASURES = [
  {id:'gold',   name:'صندوق الجواهر والذهب', eff:'دخل العيلة +٣٪', c1:'#f5c85e', c2:'#c9952c'},
  {id:'pen',    name:'القلم السحري',        eff:'مهارة +١ للكل كل يوم', c1:'#8ed7f5', c2:'#3f88ad'},
  {id:'carpet', name:'السجادة الطايرة',      eff:'الحوادث والخطف أرخص ٣٠٪', c1:'#c9a6ea', c2:'#6a56a0'},
  {id:'lamp',   name:'المصباح القديم',       eff:'أمنية مجانية كل جيل', c1:'#f5a24a', c2:'#b06a1e'},
  {id:'ring',   name:'الخاتم الأزرق',        eff:'السعادة متقلش عن ٦٠', c1:'#7ab8e8', c2:'#2e6a8a'},
  {id:'book',   name:'كتاب الحكايات',        eff:'ألماسة زيادة مع كل جيل', c1:'#ef7d9b', c2:'#b95d78'},
];
const hasTr = id => (st.treasures||[]).some(t=>t.id===id);
function checkTreasures(silent){
  if (!st.treasures) st.treasures = [];
  const g = maxGen();
  let added = 0;
  while (st.treasures.length < Math.min(TREASURES.length, g)){
    const t = TREASURES[st.treasures.length];
    st.treasures.push({ id:t.id, gen: st.treasures.length+1, day: st.day||0 });
    if (t.id==='book') st.gems = (st.gems||0)+1;
    added++;
    if (!silent){ toast('الكنز العائلي: '+t.name); sfx('gift'); }
  }
  if (added) save();
}
const decCost = (d, o) => (hasTr('carpet') && (d.k==='ev_accident' || d.k==='ev_kidnap')) ? Math.round(o.cost*0.7) : o.cost;
const pendingOf = m => (st.pending||[]).filter(d=>d.mid===m.id);
function hasPending(k, m){ return (st.pending||[]).some(d=>d.k===k && d.mid===m.id); }
function addPending(k, m, extra){
  if (st.over) return;
  if (!st.pending) st.pending = [];
  if (hasPending(k, m)) return;
  st.pending.push(Object.assign({k, mid:m.id, step:0}, extra||{}));
  const t = { school:'قرار مدرسة', college:'قرار جامعة', career:'قرار مستقبل', ev_accident:'حادثة!', ev_ill:'تعب مفاجئ', ev_kidnap:'خطف!',
    ev_pocket:'مصروف زيادة', ev_walk:'خروجة', ev_tutor:'دروس خصوصية', ev_fight:'خلاف', ev_help:'شغل البيت', babyq:'قرار خلفة' }[k] || 'قرار';
  toast(t+' عند '+m.name);
  sfx('pop'); save();
  queueDecision(st.pending[st.pending.length-1]);
}
function newDay(){
  toast('يوم جديد ('+an(st.day)+')');
  checkDeaths();
  if (hasTr('pen')) alive().forEach(m=>{ m.skill = clamp((m.skill||50)+1, 0, 100); });
  checkTreasures(true);
  if ((st.servants||[]).length){
    const hp = (hasServant('cook')?3:0) + (hasServant('maid')?2:0) + (hasServant('gardener')?1:0);
    if (hp) alive().forEach(m=>{ m.happy = clamp(m.happy+hp,0,100); });
    if (hasServant('nanny')) alive().filter(m=>m.age<18).forEach(m=>{ m.skill = clamp((m.skill||50)+1,0,100); });
  }
  if (st.babyLater){
    Object.keys(st.babyLater).forEach(k2=>{
      if ((st.day||0) < st.babyLater[k2]) return;
      const cc = st.couples.find(x=>x.id===+k2);
      delete st.babyLater[k2];
      if (!cc) return;
      const a = byId(cc.a), b = byId(cc.b);
      if (a && b && !a.dead && !b.dead && !childrenOf(cc.id).length){ addPending('babyq', a, { cid: cc.id }); }
    });
  }
  if (st.guest && (st.day - st.guest.day) >= 2){ st.guest = null; }
  if (!st.guest && st.day >= 2 && Math.random() < 0.35){
    st.guest = { name: pick(GUEST_KINDS), day: st.day };
    toast('ضيف على الباب: '+st.guest.name);
  }
  if (st.day % 3 === 0) raiseDay();
  chargeUpkeep();
}
function chargeUpkeep(){
  if (st.over) return;
  const up = upkeepDaily();
  st.coins -= up;
  const living = alive().length;
  const canFail = (st.day >= 4) && living >= 3;
  if (st.coins < 0){
    if (canFail){
      st.debtDays = (st.debtDays||0) + 1;
      const interest = Math.max(1, Math.round(-st.coins*0.10));
      st.coins -= interest;
      if (st.debtDays >= 3){ endRun(); return; }
      toast('مش قادرين نسدد! دين '+fmt(-st.coins)+' · باقي '+an(3-st.debtDays)+' يوم');
      sfx('sad');
    } else {
      st.debtDays = 0;
      toast('مصاريف البيت النهاردة '+fmt(up)+'، وسحبنا من المدخرات');
    }
  } else {
    st.debtDays = 0;
    toast('مصاريف البيت النهاردة '+fmt(up));
  }
  save();
}
function endRun(){
  st.over = true; st.debtDays = 3; ui.sheet = null; ui.decQueued = false; ui.decId = null;
  sfx('sad'); save();
}
function queueDecision(d){
  if (!d) return;
  if (ui.sheet && ui.sheet!=='decide' && ui.sheet!=='result'){ ui.decQueued = true; return; }
  if (ui.sheet) return;
  ui.decId = d; ui.sheetAnim = 0; openSheet('decide');
}
function raiseDay(){
  let any = false;
  st.members.forEach(m=>{
    if (m.dead || !m.job) return;
    const cur = m.raise||0;
    if (cur < 0.6){ m.raise = Math.min(0.6, cur + 0.03); any = true; }
  });
  if (any) toast('مرتبات العيلة زادت لوحدها');
}
function checkDecisions(){
  if (st.over) return;
  if (!st.pending) st.pending = [];
  st.pending = st.pending.filter(d=>{ const m = byId(d.mid); return m && !m.dead; });
  const live = alive();
  live.forEach(m=>{
    if (m.age>=6 && m.age<=17 && !m.eduSchool) addPending('school', m);
    else if (m.age>=18 && m.age<=24 && !m.eduCollege) addPending('college', m);
    else if (m.age>=18 && m.eduCollege && !m.sector && !m.job) addPending('career', m);
  });
  const day = st.day||0;
  if (st.nextEvDay===undefined) st.nextEvDay = day + 4;
  if (day >= st.nextEvDay && day >= 3 && live.length >= 3 && !st.pending.some(d=>d.k.indexOf('ev_')===0)){
    const cands = [];
    live.forEach(m=>{
      if (m.age < 6 || m.awayUntil > day) return;
      if (m.age <= 24) cands.push({k:'ev_pocket', m, w:3});
      if (m.age >= 6 && m.age <= 17) cands.push({k:'ev_tutor', m, w:2});
      if (m.age >= 10 && m.age <= 22) cands.push({k:'ev_help', m, w:2});
      cands.push({k:'ev_walk', m, w:3});
      cands.push({k:'ev_ill', m, w:3});
      if (live.length >= 2) cands.push({k:'ev_fight', m, w:2});
      cands.push({k:'ev_accident', m, w:1});
      cands.push({k:'ev_kidnap', m, w:0.5});
    });
    if (cands.length){
      const tot = cands.reduce((a,c)=>a+c.w, 0);
      let r = Math.random()*tot, chosen = cands[0];
      for (let i=0;i<cands.length;i++){ r -= cands[i].w; if (r<=0){ chosen = cands[i]; break; } }
      const extra = {};
      if (chosen.k==='ev_fight'){
        const other = live.filter(x=>x.id!==chosen.m.id);
        if (other.length) extra.oid = pick(other).id;
      }
      addPending(chosen.k, chosen.m, extra);
      st.nextEvDay = day + 2 + Math.floor(Math.random()*3);
    }
  }
}
function decisionInfo(d){
  const m = byId(d.mid); if (!m) return null;
  const nm = m.name;
  const O = (name, sub, cost, res, fn)=>({name, sub, cost, res, fn});
  const sk = (n)=>{ m.skill = clamp((m.skill||50)+n,0,100); };
  const lv = (n)=>{ m.love = clamp((m.love||50)+n,0,100); };
  const hp = (n)=>{ m.happy = clamp(m.happy+n,0,100); };
  const day = st.day||0;
  if (d.k==='school') return { m, title:'مدرسة '+nm, line:nm+' كبر وجه وقت المدرسة. تختاري إيه؟', opts:[
    O('مدرسة حكومية','مهارة +٦ · حب +٣',200,'اتقبل في المدرسة الحكومية، ومهارته زادت',()=>{ sk(6); lv(3); m.eduSchool='gov'; }),
    O('مدرسة خاصة','مهارة +١٠ · سعادة +٥ · دخل أعلى بعدين',300,'دخل مدرسة خاصة، ومستواه أعلى من الأول',()=>{ sk(10); hp(5); m.eduMul=(m.eduMul||0)+0.04; m.eduSchool='priv'; }),
    O('مدرسة لغات','مهارة +٧ · حب +٨',250,'اتقبل في مدرسة اللغات وبقى بيحب المدرسة',()=>{ sk(7); lv(8); m.eduSchool='lang'; }),
    O('تعليم في البيت','مهارة +٢ · مجاني',0,'هيتعلم في البيت، شوية مهارة وبس',()=>{ sk(2); m.eduSchool='home'; }),
  ]};
  if (d.k==='college') return { m, title:'جامعة '+nm, line:nm+' خلص المدرسة. إيه الخطوة الجاية؟', opts:[
    O('جامعة حكومية','مهارة +١٠ · دخل أعلى بعدين',250,'اتقبل في الجامعة الحكومية',()=>{ sk(10); m.eduMul=(m.eduMul||0)+0.08; m.eduCollege='gov'; }),
    O('جامعة خاصة','مهارة +١٤ · دخل أعلى كتير',300,'اتقبل في الجامعة الخاصة، ودخله هيعلى',()=>{ sk(14); m.eduMul=(m.eduMul||0)+0.12; m.eduCollege='priv'; }),
    O('معهد فني','مهارة +٨ · سعادة +٤',200,'دخل المعهد الفني واتعلم صنعة',()=>{ sk(8); hp(4); m.eduMul=(m.eduMul||0)+0.05; m.eduCollege='tech'; }),
    O('شغل على طول','من غير دراسة · مجاني',0,'قرر يشتغل من غير دراسة',()=>{ lv(3); m.eduCollege='work'; }),
  ]};
  if (d.k==='career'){
    if (!d.step) return { m, title:'مستقبل '+nm, line:'شغل حكومي ولا خاص؟', opts:[
      O('حكومي','دخل ثابت وراحة · سعادة +٥',0,'اتجه للشغل الحكومي، وراحته في الأول',()=>{ m.sector='gov'; hp(5); d.step=1; d.keep=1; }),
      O('خاص','دخل أعلى ×١٫١٢ وتعب أكتر',0,'اتجه للشغل الخاص، دخل أعلى وتعب أكتر',()=>{ m.sector='priv'; hp(-3); d.step=1; d.keep=1; }),
    ]};
    return { m, title:'مجال '+nm, line:'أي مجال '+nm+' يشتغل فيه؟', opts:Object.keys(FIELDS).map(f=>
      O(FIELDS[f].name, FIELDS[f].jobs.map(j=>JOBS[j].name).join(' · '), 0, 'اختار مجال '+FIELDS[f].name+'، ودلوقتي يختار الشغل', ()=>{ m.field=f; d.openJob=1; })) };
  }
  if (d.k==='babyq'){
    const cc = st.couples.find(x=>x.id===d.cid);
    const other = cc ? byId(cc.a===m.id ? cc.b : cc.a) : null;
    const on = other ? other.name : 'شريكه';
    const bc = babyCost(d.cid);
    return { m, title:'خلفة؟', line:nm+' و'+on+' اتجوزوا. يخلفوا دلوقتي ولا بعدين؟', opts:[
      O('خلفوا دلوقتي','نختار اسم البيبي على طول · '+fmt(bc)+' كوينز', 0, 'قرروا يخلفوا دلوقتي، ونجهز اسم البيبي', ()=>{ d.openBaby = 1; }),
      O('نأجلها ٣ أيام','هنفتكرها تاني بعد ٣ أيام', 0, 'قرروا يخلوا الخلفة لبعدين', ()=>{ if(!st.babyLater) st.babyLater={}; st.babyLater[d.cid] = (st.day||0)+3; }),
    ]};
  }
  if (d.k==='ev_accident') return { m, title:'حادثة!', line:nm+' اتعرض لحادثة. تعملي إيه؟', opts:[
    O('مستشفى خاص','يتعالج بسرعة · سعادة +٤',300,'اتعالج في مستشفى خاص وبقى تمام',()=>{ hp(4); }),
    O('مستشفى حكومي','يرتاح يوم · دخله بيقل',120,'اتعالج في الحكومي وهيرتاح يوم',()=>{ m.sickUntil = day+1; }),
    O('علاج في البيت','يرتاح ٣ أيام · سعادة −١٢',0,'هيتعالج في البيت ويرتاح ٣ أيام',()=>{ m.sickUntil = day+3; hp(-12); sk(-4); }),
  ]};
  if (d.k==='ev_ill') return { m, title:'تعب مفاجئ', line:nm+' تعبان فجأة. تعملي إيه؟', opts:[
    O('دكتور','يخف خلاص · سعادة +٣',250,'راح للدكتور وخد الدوا وخِف',()=>{ hp(3); }),
    O('دوا من الصيدلية','يرتاح يوم · دخله بيقل',80,'جاب دوا من الصيدلية وهيرتاح يوم',()=>{ m.sickUntil = day+1; }),
    O('راحة في البيت','يرتاح ٣ أيام · سعادة −٨',0,'هيرتاح في البيت ٣ أيام',()=>{ m.sickUntil = day+3; hp(-8); }),
  ]};
  if (d.k==='ev_kidnap') return { m, title:'خطف!', line:nm+' اتخطف! ومحدش هيروح من العيلة للأبد.', opts:[
    O('ادفع الفدية','يرجع حالاً · سعادة −٥',350,'دفعنا الفدية ورجع البيت حالاً',()=>{ hp(-5); }),
    O('بلّغ الشرطة','يرجع بعد يومين من غير دخل · سعادة −١٠',100,'الشرطة رجّعته بعد يومين',()=>{ m.awayUntil = day+2; hp(-10); }),
    O('فاوض بنفسك','يرجع بعد ٣ أيام · سعادة −١٥',0,'فاوضنا ورجع بعد ٣ أيام، وتعب جامد',()=>{ m.awayUntil = day+3; hp(-15); lv(-5); }),
  ]};
  if (d.k==='ev_pocket') return { m, title:'مصروف زيادة', line:nm+' بيطلب مصروف زيادة. تديله؟', opts:[
    O('أديله زيادة','سعادة +٧ · حب +٦',60,'خد مصروف زيادة وبقى مبسوط',()=>{ hp(7); lv(6); }),
    O('لأ، مفيش زيادة','سعادة −٤ · حب −٢',0,'مخدش زيادة وزعل شوية',()=>{ hp(-4); lv(-2); }),
  ]};
  if (d.k==='ev_walk') return { m, title:'نخرج نتمشى؟', line:nm+' بيقول نخرج كلنا نتمشى. نخرج؟', opts:[
    O('نخرج كلنا','العيلة كلها سعادة +٦',120,'خرجنا كلنا واتمشينا، والكل رجع مبسوط',()=>{ alive().forEach(x=>{ x.happy = clamp(x.happy+6,0,100); }); }),
    O('نقعد في البيت','سعادة −٢',0,'قعدنا في البيت وهو زعل شوية',()=>{ hp(-2); }),
  ]};
  if (d.k==='ev_tutor') return { m, title:'دروس خصوصية', line:nm+' ضعيف في الدراسة. نجيبله مدرس؟', opts:[
    O('مدرس خصوصي','مهارة +١٢ · سعادة −٢',200,'بقى معاه مدرس خصوصي ومستواه اتحسن',()=>{ sk(12); hp(-2); }),
    O('هذاكر لوحده','مهارة +٣',0,'قرر يذاكر لوحده، ومستواه اتحسن شوية',()=>{ sk(3); }),
  ]};
  if (d.k==='ev_fight'){
    const o = byId(d.oid) || alive().find(x=>x.id!==m.id);
    const on = o ? o.name : 'حد تاني';
    return { m, title:'خلاف بين اتنين', line:nm+' و'+on+' اتخانقوا. تتدخلي؟', opts:[
      O('أتدخل وأحلها','حب +٨ للاتنين',0,'تدخلت وحلت الخلاف بينهم',()=>{ lv(8); if (o){ o.love = clamp((o.love||50)+8,0,100); } }),
      O('أسيبهم يحلوها','سعادة −٦ للاتنين',0,'سيبتهم يحلوها لوحدهم وزعلوا شوية',()=>{ hp(-6); if (o){ o.happy = clamp(o.happy-6,0,100); } }),
    ]};
  }
  if (d.k==='ev_help') return { m, title:'شغل البيت', line:nm+' عرض يساعد في شغل البيت مقابل مصروف.', opts:[
    O('أديله مصروف','سعادة +٦ · حب +٥ · مهارة +٢',50,'ساعد في البيت وخد مصروفه',()=>{ hp(6); lv(5); sk(2); }),
    O('يساعد من غير فلوس','حب +٢ · سعادة −٣',0,'ساعد من غير مصروف وزعل شوية',()=>{ lv(2); hp(-3); }),
  ]};
  return null;
}
function answerDecision(d, i){
  const info = decisionInfo(d); if (!info) { st.pending = st.pending.filter(x=>x!==d); return; }
  const o = info.opts[i]; if (!o) return;
  const cst = decCost(d, o);
  if (st.coins < cst){ sfx('sad'); toast('محتاجة '+fmt(cst)+' كوينز'); return; }
  st.coins -= cst;
  if (st.stats) st.stats.dec = (st.stats.dec||0) + 1;
  o.fn();
  const m = info.m;
  sfx('buy'); addXp(2);
  if (d.keep){ d.keep = 0; save(); ui.decId = d; ui.sheetAnim = 1; return; }
  st.pending = st.pending.filter(x=>x!==d);
  save();
  ui.result = { mid:m.id, title:info.title, line:o.res || (o.name+' خلص'), sub:incomeLine(m),
    next:(d.k==='career' && d.openJob ? 'job' : (d.openBaby ? 'baby' : null)), cid:d.cid };
  ui.sheetAnim = 0; openSheet('result');
}
function closeResult(){
  const r = ui.result; ui.result = null;
  if (r && r.next==='job'){ const m = byId(r.mid); if (m){ ui.jobFor = m; ui.sel = m; ui.jobPage = 0; openSheet('job'); return; } }
  if (r && r.next==='baby'){ openBaby(r.cid); return; }
  if ((st.pending||[]).length){ ui.decId = st.pending[0]; ui.sheetAnim = 0; openSheet('decide'); return; }
  closeSheet();
}
function openDecisions(){
  checkDecisions();
  if (!st.pending.length){ toast('مفيش قرارات مستنية'); return; }
  ui.decId = st.pending[0]; openSheet('decide');
}
const isWidow = m => !!(m && m.spouseId && isDead(byId(m.spouseId)));
function kidsOfAll(m){ return st.members.filter(k=>k.parentCouple && st.couples.some(c=>c.id===k.parentCouple && (c.a===m.id||c.b===m.id))); }
function freshRun(){
  resetting = true;
  try { localStorage.removeItem('moonfam_v2'); } catch(e){}
  setTimeout(()=>{ location.reload(); }, 150);
}
function openBaby(coupleId){
  const c = st.couples.find(x=>x.id===coupleId); if (!c) return;
  if (isDead(byId(c.a)) || isDead(byId(c.b))){ toast('مفيش بيبي من غير الاتنين'); return; }
  const blk = babyBlock(coupleId); if (blk){ toast(blk); return; }
  const cost = babyCost(coupleId);
  if (st.coins < cost){ sfx('sad'); toast('محتاجة '+fmt(cost)+' كوينز للبيبي'); return; }
  ui.candCouple = coupleId;
  ui.babyGender = nextBabyGender(coupleId);
  ui.namePool = Math.floor(Math.random()*500);
  ui.nameCands = babyNameCands(ui.babyGender);
  openSheet('name');
}
function confirmBaby(name){
  const c = st.couples.find(x=>x.id===ui.candCouple); if (!c) return;
  const cost = babyCost(c.id);
  if (babyBlock(c.id)) return;
  if (st.coins < cost){ sfx('sad'); return; }
  if (st.members.some(x=>x.name===name)){
    name = uniqueName(ui.babyGender==='m'?BOY_NAMES:GIRL_NAMES, null, st.members.length, st.members.map(x=>x.name), null);
  }
  st.coins -= cost;
  const b = addMember({ gender:ui.babyGender, name, age:0, gen:c.gen+1, parentCouple:c.id,
    frame: ui.babyGender==='f'?0:1, happy:80 });
  checkTreasures(false);
  const a = byId(c.a), bb = byId(c.b);
  if (a) a.happy = clamp(a.happy+10,0,100);
  if (bb) bb.happy = clamp(bb.happy+10,0,100);
  confetti(40); sfx('baby'); toast('مبروك! '+name+' جه العيلة'); addXp(8);
  if ((st.genRewarded===undefined ? 0 : st.genRewarded) < b.gen){ st.genRewarded = b.gen; st.gems += 1; setTimeout(()=>toast('جيل جديد في العيلة! +١ ألماسة'), 1500); }
  ui.sheet = 'member'; ui.sel = b; save();
}
function villageLv(id){ if (!st.village) st.village = {}; return st.village[id]||0; }
function villageCost(v){ const lv = villageLv(v.id); return Math.round(v.price * Math.pow(1.9, lv)); }
function staffOf(id){ if (!st.staff) st.staff = {}; if (!st.staff[id]) st.staff[id] = { w:0, mgr:null }; return st.staff[id]; }
function hireCost(id){ const v = VILLAGE.find(z=>z.id===id); return v ? Math.round(400*Math.pow(1.7, staffOf(id).w)) : 0; }
function staffBonus(id){
  const v = VILLAGE.find(z=>z.id===id); if (!v) return 1;
  const sf = staffOf(id);
  const wMul = 1 + 0.3*sf.w;
  const m = sf.mgr ? byId(sf.mgr) : null;
  const mMul = (m && v.jobs.includes(m.job)) ? 1.6 : (m ? 1.15 : 1);
  return wMul*mMul;
}
function managerFits(id, m){ const v = VILLAGE.find(z=>z.id===id); return !!(v && m && v.jobs.includes(m.job)); }
function jobsText(v){ return v.jobs.map(k=>JOBS[k].name).join(' أو '); }
function eligibleManagers(id){
  return st.members.filter(m=>!m.dead && m.job && stageOf(m.age).id !== 'baby' && stageOf(m.age).id !== 'child' && stageOf(m.age).id !== 'teen');
}
function villageRate(){
  return VILLAGE.reduce((s,v)=>{
    const lv = villageLv(v.id); if (!lv) return s;
    return s + v.rate*lv*staffBonus(v.id);
  }, 0);
}
function hireWorker(id){
  const v = VILLAGE.find(z=>z.id===id); if (!v || !villageLv(id)) return;
  const sf = staffOf(id);
  if (sf.w >= v.need){ toast('المبنى مليان عمال'); return; }
  const cost = hireCost(id);
  if (st.coins < cost){ sfx('sad'); toast('محتاجة '+fmt(cost)+' كوينز للعامل'); return; }
  st.coins -= cost; sf.w++;
  sfx('buy'); toast('عامل جديد في '+v.name); addXp(3); save();
}
function setManager(id, memberId){
  const v = VILLAGE.find(z=>z.id===id); if (!v) return;
  const sf = staffOf(id);
  const m = memberId ? byId(memberId) : null;
  if (m && !v.jobs.includes(m.job)){ toast(v.name+' عايزة '+jobsText(v)); return; }
  sf.mgr = m ? m.id : null;
  sfx('tap'); toast(m ? m.name+' بقى مدير '+v.name : 'اتشال المدير');
  save();
}
function villageHappy(){ return VILLAGE.reduce((s,v)=>s + (v.happy||0)*villageLv(v.id), 0); }
function buyVillage(v){
  const lv = villageLv(v.id), cost = villageCost(v);
  if (lv >= 3){ toast('المبنى وصل لأعلى مستوى'); return; }
  if (st.coins < cost){ sfx('sad'); toast('محتاجة '+fmt(cost)+' كوينز'); return; }
  st.coins -= cost; st.invested += cost;
  if (!st.village[v.id]){ if (!st.vOrder) st.vOrder = []; st.vOrder.push(v.id); }
  st.village[v.id] = lv+1;
  st.members.forEach(m=>{ m.happy = clamp(m.happy + (v.happy||0), 0, 100); });
  staffOf(v.id);
  st.gems += 1;
  sfx('buy'); addXp(6);
  toast((lv ? v.name+' اتطوّر' : 'بنينا '+v.name+' في القرية')+' · +١ ألماسة');
  save();
}
function buyHouse(){
  const hn = houseNext(); if (!hn) { toast('أكبر بيت في اللعبة!'); return; }
  if (st.coins < hn.price){ sfx('sad'); toast('محتاجة '+fmt(hn.price)+' كوينز'); return; }
  st.coins -= hn.price; st.invested += hn.price; st.houseLv++;
  st.members.forEach(m=>{ m.happy = clamp(m.happy+5,0,100); });
  confetti(60); sfx('buy'); toast('مبروك! '+hn.name); addXp(15); save();
}
function buyDecor(d){
  if (st.owned[d.id]) return;
  if (st.coins < d.price){ sfx('sad'); toast('محتاجة '+fmt(d.price)+' كوينز'); return; }
  st.coins -= d.price; st.invested += d.price; st.owned[d.id] = 1;
  sparkle(360, 1000, 14); sfx('buy'); toast('اتضاف: '+d.name); addXp(5); save();
}
function buyChar(c){
  const bal = c.cur==='gems' ? st.gems : st.crowns;
  if (bal < c.price){ sfx('sad'); toast(c.cur==='gems'?'محتاجة ألماس أكتر':'محتاجة تيجان أكتر'); return; }
  if (c.cur==='gems') st.gems -= c.price; else st.crowns -= c.price;
  const m = addMember({ gender:c.gender, variant:'b', name:(st.members.some(x=>x.name===c.name) ? uniqueName(c.gender==='f'?WOMAN_NAMES:MAN_NAMES, null, Math.floor(Math.random()*500), st.members.map(x=>x.name), null) : c.name), age:26, job:c.job, gen:0, happy:78,
    frame: c.gender==='f'?0:1 });
  confetti(40); sfx('wed'); toast(c.name+' انضم للعيلة'); addXp(10);
  const p = pos[m.id] || {x:360,y:400}; sparkle(p.x,p.y); save();
}
function claimDaily(){
  const today = new Date().toDateString();
  if (st.daily.date === today && st.daily.claimed){ sfx('sad'); toast('خدتي هديتك النهاردة'); return; }
  st.daily = { date:today, claimed:true };
  st.coins += 150; st.gems += 1;
  confetti(36); sfx('gift'); toast('هدية النهاردة: ١٥٠ كوينز + ألماسة'); save();
}
function nextStory(){ return STORY.find(s=>!st.story.done.includes(s.id)); }
function storyReady(){ const s = nextStory(); if (!s) return null; return s.trig(st) ? s : null; }
function startStory(){
  const s = storyReady() || nextStory();
  if (!s) { toast('مفيش فصول جديدة دلوقتي'); return; }
  ui.storyId = s.id; ui.storyLine = 0; openSheet('story');
}
function advanceStory(){
  const s = STORY.find(x=>x.id===ui.storyId); if (!s) return;
  ui.storyLine++;
  if (ui.storyLine >= s.lines.length){
    if (!st.story.done.includes(s.id)) st.story.done.push(s.id);
    st.crowns += s.reward.crowns; st.gems += 1; addXp(s.reward.xp);
    sfx('gift'); toast('خلصنا فصل '+s.title+'! +'+an(s.reward.crowns)+' تاج و١ ألماسة');
    ui.sheet = null; ui.storyId = null; save();
  } else sfx('pop');
}

/* ---------- draw helpers ---------- */
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
const TSZ = s2 => Math.round(s2 >= 18 ? s2*1.12 : s2*1.04);
function text(s,x,y,size,color,align,weight){ size = TSZ(size); ctx.direction='rtl'; ctx.fillStyle=color||'#4a3b32'; ctx.font=(weight||'bold')+' '+size+'px "Segoe UI", Tahoma, Arial, sans-serif'; ctx.textAlign=align||'center'; ctx.textBaseline='middle'; ctx.fillText(s,x,y); }
function fitText(s,x,y,size,color,align,maxW){
  size = TSZ(size);
  let sz = size;
  ctx.font = 'bold '+sz+'px "Segoe UI", Tahoma, Arial, sans-serif';
  while (sz > 13 && ctx.measureText(s).width > maxW){ sz--; ctx.font = 'bold '+sz+'px "Segoe UI", Tahoma, Arial, sans-serif'; }
  text(s,x,y,sz,color,align);
}
function coinIcon(x,y,r){ ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.strokeStyle='#c9962e'; ctx.lineWidth=2.5; ctx.stroke(); text('ج',x,y+1,r*1.05,'#8a6420'); }
function gemIcon(x,y,s){ ctx.fillStyle='#8ed7f5'; ctx.beginPath(); ctx.moveTo(x,y-s); ctx.lineTo(x+s*.8,y); ctx.lineTo(x,y+s); ctx.lineTo(x-s*.8,y); ctx.closePath(); ctx.fill(); ctx.strokeStyle='#4fa8cf'; ctx.lineWidth=2; ctx.stroke(); }
function crownIcon(x,y,s){ ctx.fillStyle='#f0c14b'; ctx.strokeStyle='#b98a1e'; ctx.lineWidth=2.5;
  ctx.beginPath(); ctx.moveTo(x-s,y+s*.7); ctx.lineTo(x-s,y-s*.4); ctx.lineTo(x-s*.4,y+s*.1); ctx.lineTo(x,y-s); ctx.lineTo(x+s*.4,y+s*.1); ctx.lineTo(x+s,y-s*.4); ctx.lineTo(x+s,y+s*.7); ctx.closePath(); ctx.fill(); ctx.stroke(); }
function drawSticker(s,x,y,scale){
  const k = scale||1;
  if (s==='glasses'){ ctx.strokeStyle='#3a3230'; ctx.lineWidth=4*k;
    ctx.beginPath(); ctx.arc(x-22*k,y,16*k,0,7); ctx.stroke(); ctx.beginPath(); ctx.arc(x+22*k,y,16*k,0,7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x-6*k,y); ctx.lineTo(x+6*k,y); ctx.stroke(); }
  else if (s==='crown'){ ctx.fillStyle='#f5c85e'; ctx.strokeStyle='#c9962e'; ctx.lineWidth=2.5*k;
    ctx.beginPath(); ctx.moveTo(x-26*k,y+6*k); ctx.lineTo(x-26*k,y-12*k); ctx.lineTo(x-13*k,y-2*k); ctx.lineTo(x,y-18*k); ctx.lineTo(x+13*k,y-2*k); ctx.lineTo(x+26*k,y-12*k); ctx.lineTo(x+26*k,y+6*k); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (s==='bow'){ ctx.fillStyle='#ef7d9b';
    ctx.beginPath(); ctx.ellipse(x-12*k,y-12*k,12*k,8*k,-.4,0,7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x+12*k,y-12*k,12*k,8*k,.4,0,7); ctx.fill();
    ctx.fillStyle='#d95d7f'; ctx.beginPath(); ctx.arc(x,y-12*k,5*k,0,7); ctx.fill(); }
}
function drawPortrait(m, x, y, r, blink){
  const key = portraitKey(m);
  const im = IMG[blink ? key+'_blink' : key] || IMG[key];
  ctx.save();
  ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.clip();
  ctx.fillStyle='#fff7ee'; ctx.fillRect(x-r,y-r,r*2,r*2);
  if (im) ctx.drawImage(im, x-r, y-r, r*2, r*2);
  ctx.restore();
  ctx.strokeStyle='rgba(120,80,60,.30)'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
  if (m.sticker && m.sticker!=='none') drawSticker(m.sticker, x, y - r*0.05, r/46);
}
function frameColor(m){ return FRAMES[m.frame % FRAMES.length]; }
function happyHearts(x,y,happy,s){
  const k = s||7;
  for (let i=0;i<3;i++){
    const filled = happy >= (i+1)*(100/3)*0.6;
    ctx.fillStyle = filled ? '#ef7d9b' : 'rgba(180,150,140,.35)';
    const hx = x + i*(k*2.6);
    ctx.beginPath(); ctx.arc(hx-k*0.45,y,k*0.55,0,7); ctx.arc(hx+k*0.45,y,k*0.55,0,7); ctx.lineTo(hx,y+k*1.5); ctx.fill();
  }
}

/* ---------- background / yard ---------- */
function drawBg(){
  if (bgImg) ctx.drawImage(bgImg,0,0,W,H); else { ctx.fillStyle='#bfe8d8'; ctx.fillRect(0,0,W,H); }
  ctx.fillStyle='rgba(255,255,255,.75)';
  for (let i=0;i<3;i++){ const cx = ((NOW*11 + i*260) % (W+240)) - 120; const cy = 250 + i*66;
    ctx.beginPath(); ctx.ellipse(cx,cy,68,24,0,0,7); ctx.ellipse(cx+38,cy+8,48,18,0,0,7); ctx.ellipse(cx-42,cy+9,42,16,0,0,7); ctx.fill(); }
  for (let i=0;i<10;i++){ const a = .3+.7*Math.abs(Math.sin(NOW*1.2+i*2.1));
    ctx.fillStyle='rgba(255,250,200,'+(a*.75)+')'; const sx2=(i*73)%680+20, sy2=(i*97)%230+40;
    ctx.beginPath(); ctx.arc(sx2,sy2,2.5,0,7); ctx.fill(); }
}
function drawHouse(){
  const lv = st.houseLv;
  const baseX = 470, baseY = 1010;
  for (let i=2;i<=lv;i++){
    const side = (i%2===0) ? -1 : 1;
    const wx = baseX + side*(150 + Math.floor((i-2)/2)*150), wy = baseY + (i>=4? -40:0);
    ctx.save();
    ctx.fillStyle = '#f7ecdc'; ctx.strokeStyle = 'rgba(90,60,45,.55)'; ctx.lineWidth = 4;
    rr(wx-58, wy-40, 116, 88, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#cf8f6d'; ctx.beginPath();
    ctx.moveTo(wx-72, wy-38); ctx.lineTo(wx, wy-92); ctx.lineTo(wx+72, wy-38); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8d98a'; ctx.strokeStyle = 'rgba(90,60,45,.45)';
    rr(wx-32, wy-8, 34, 30, 6); ctx.fill(); ctx.stroke();
    rr(wx+10, wy-8, 26, 30, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef9db0'; for (let f=0;f<3;f++){ ctx.beginPath(); ctx.arc(wx-40+f*40, wy+58, 7, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}
function drawVillageHouse(x, y, sc, v, lv){
  ctx.save(); ctx.translate(x,y); ctx.scale(sc,sc);
  const w=58, h=38;
  ctx.fillStyle='rgba(90,70,55,.15)'; ctx.beginPath(); ctx.ellipse(0,3,w*0.60,8,0,0,7); ctx.fill();
  ctx.fillStyle='#fffaf0'; rr(-w/2-2,-h-2,w+4,h+4,9); ctx.fill();
  ctx.fillStyle=v.color; rr(-w/2,-h,w,h,7); ctx.fill();
  ctx.strokeStyle='rgba(110,80,60,.5)'; ctx.lineWidth=2.4; ctx.stroke();
  ctx.fillStyle='#fffaf0'; ctx.beginPath(); ctx.moveTo(-w/2-12,-h+1); ctx.lineTo(0,-h-28); ctx.lineTo(w/2+12,-h+1); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#d9875f'; ctx.beginPath(); ctx.moveTo(-w/2-8,-h+3); ctx.lineTo(0,-h-24); ctx.lineTo(w/2+8,-h+3); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='rgba(110,80,60,.5)'; ctx.lineWidth=2.4; ctx.stroke();
  ctx.fillStyle='#c9825f'; rr(w/2-18,-h-19,11,19,3); ctx.fill(); ctx.stroke();
  ctx.fillStyle='rgba(90,60,40,.07)'; rr(-w/2+2,-h+2,w-4,7,4); ctx.fill();
  ctx.fillStyle='#9c6b4a'; rr(-22,-24,16,24,5); ctx.fill();
  ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(-9,-12,2.4,0,7); ctx.fill();
  const glow = 0.55 + 0.35*Math.abs(Math.sin(NOW*1.6 + x*0.05));
  ctx.fillStyle='rgba(255,228,150,'+(glow*0.32)+')'; ctx.beginPath(); ctx.arc(9,-21,14,0,7); ctx.fill();
  ctx.fillStyle='rgba(255,234,170,'+glow+')'; rr(6,-29,15,15,4); ctx.fill();
  ctx.strokeStyle='rgba(150,110,60,.6)'; ctx.lineWidth=1.7;
  ctx.beginPath(); ctx.moveTo(13.5,-29); ctx.lineTo(13.5,-14); ctx.moveTo(6,-21.5); ctx.lineTo(21,-21.5); ctx.stroke();
  ctx.fillStyle='rgba(110,80,60,.07)'; rr(-w/2+1,-7,w-2,7,4); ctx.fill();
  ctx.restore();
  const pw = Math.round(50*Math.max(0.7, sc));
  const py = y + 7;
  ctx.fillStyle='#fffaf0'; rr(x-pw/2, py, pw, 17, 8); ctx.fill();
  ctx.strokeStyle='rgba(110,80,60,.4)'; ctx.lineWidth=1.8; ctx.stroke();
  for (let i=0;i<3;i++){
    ctx.fillStyle = i<lv ? '#f0b93c' : '#d5c9bb';
    ctx.beginPath(); ctx.arc(x-pw*0.25+i*pw*0.25, py+8.5, 4.2, 0, 7); ctx.fill();
  }
}
function drawYard(){
  drawHouse();
  if (st.owned.flowers){ for (let i=0;i<8;i++){ const fx=58+i*84, fy=1046+((i%2)*14);
    ctx.strokeStyle='#5d9b58'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(fx,fy+30); ctx.lineTo(fx,fy); ctx.stroke();
    ctx.fillStyle=FRAMES[i%FRAMES.length]; for(let p2=0;p2<5;p2++){ const an2=p2*1.256+NOW*.3;
      ctx.beginPath(); ctx.arc(fx+Math.cos(an2)*10, fy+Math.sin(an2)*10, 7,0,7); ctx.fill(); }
    ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(fx,fy,6,0,7); ctx.fill(); } }
  if (st.owned.tree){ ctx.save(); ctx.translate(96,978);
    ctx.strokeStyle='#7a5a3a'; ctx.lineWidth=13; ctx.beginPath(); ctx.moveTo(0,120); ctx.lineTo(0,18); ctx.stroke();
    ctx.fillStyle='#f5b8c9'; [[-36,8,38],[26,-10,42],[0,-46,46],[-14,-22,36],[22,22,30]].forEach(o=>{ ctx.beginPath(); ctx.arc(o[0],o[1],o[2],0,7); ctx.fill(); });
    ctx.fillStyle='rgba(245,184,201,.9)'; for(let i=0;i<5;i++){ const px2=-46+((NOW*20+i*37)%104), py2=-36+((NOW*13+i*51)%150);
      ctx.beginPath(); ctx.ellipse(px2,py2,6,4,.6,0,7); ctx.fill(); }
    ctx.restore(); }
  if (st.owned.lanterns){ for (let i=0;i<6;i++){ const lx=80+i*112, ly=1036+Math.sin(i*1.7)*10;
    ctx.strokeStyle='rgba(120,90,70,.6)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(lx,ly-22); ctx.lineTo(lx,ly-12); ctx.stroke();
    ctx.fillStyle='rgba(245,200,94,'+(0.55+0.35*Math.abs(Math.sin(NOW*2+i)))+')'; ctx.strokeStyle='#b98a1e'; ctx.lineWidth=2;
    rr(lx-11, ly-12, 22, 26, 7); ctx.fill(); ctx.stroke(); } }
  if (st.owned.swing){ ctx.save(); ctx.translate(620,1044);
    ctx.strokeStyle='#8a6a48'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(-46,60); ctx.lineTo(0,-40); ctx.lineTo(46,60); ctx.stroke();
    ctx.strokeStyle='#b98a5e'; ctx.lineWidth=3;
    const sw = Math.sin(NOW*1.4)*10;
    ctx.beginPath(); ctx.moveTo(sw-16,-28); ctx.lineTo(sw-16,20); ctx.moveTo(sw+16,-28); ctx.lineTo(sw+16,20); ctx.stroke();
    ctx.fillStyle='#cdb8ec'; rr(sw-24,18,48,12,6); ctx.fill();
    ctx.restore(); }
  if (st.owned.fountain){ ctx.save(); ctx.translate(360,1066);
    ctx.fillStyle='#bfe0ea'; ctx.strokeStyle='rgba(70,110,130,.5)'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.ellipse(0,18,64,20,0,0,7); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#d8eef4'; ctx.beginPath(); ctx.ellipse(0,10,40,12,0,0,7); ctx.fill();
    for (let i=0;i<5;i++){ const t2=(NOW*1.6+i*0.5)%1; ctx.fillStyle='rgba(150,210,230,'+(1-t2)*0.8+')';
      ctx.beginPath(); ctx.arc(Math.sin(i*2.4)*14, 8 - t2*54, 3.5, 0, 7); ctx.fill(); }
    ctx.restore(); }
}


function drawVillageBand(){
  const order = (st.vOrder || VILLAGE.map(v=>v.id)).filter(id=>villageLv(id)>0);
  const n = order.length;
  const top = 1080, bot = 1218;
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, '#d9eeb8'); g.addColorStop(1, '#c3e0a2');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, top+16);
  ctx.quadraticCurveTo(180, top-6, 360, top+8);
  ctx.quadraticCurveTo(540, top+22, 720, top+2);
  ctx.lineTo(720, bot); ctx.lineTo(0, bot); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(150,185,120,.45)';
  ctx.beginPath();
  ctx.moveTo(0, top+22);
  ctx.quadraticCurveTo(180, top, 360, top+14);
  ctx.quadraticCurveTo(540, top+28, 720, top+8);
  ctx.lineTo(720, top+15);
  ctx.quadraticCurveTo(540, top+35, 360, top+21);
  ctx.quadraticCurveTo(180, top+7, 0, top+29);
  ctx.closePath(); ctx.fill();
  [[10, bot-8],[710, bot-10]].forEach(b=>{
    ctx.fillStyle = '#9ed19a'; ctx.beginPath(); ctx.arc(b[0], b[1], 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#b6e0b0'; ctx.beginPath(); ctx.arc(b[0]-5, b[1]-5, 10, 0, 7); ctx.fill();
  });
  if (!n) return;
  const sc = n<=6 ? 0.95 : 0.68;
  const sp = n>1 ? Math.min(150, 640/(n-1)) : 0;
  const x0 = 360 - (sp*(n-1))/2;
  order.forEach((id,i)=>{
    const v = VILLAGE.find(z=>z.id===id); if (!v) return;
    drawVillageHouse(x0 + i*sp, 1148, sc, v, villageLv(id));
  });
}

/* ---------- tree ---------- */
function drawTreePanel(){
  ctx.fillStyle = 'rgba(255,252,244,.34)';
  rr(14, 236, W-28, 830, 30); ctx.fill();
}
function drawConnectors(){
  ctx.lineWidth=5; ctx.lineCap='round';
  st.couples.forEach(c=>{
    const a2 = pos[c.a], b2 = pos[c.b];
    if (!a2 && !b2) return;
    const pa = a2 || b2, pb = b2 || a2;
    const card = cardOf(c.gen);
    const parentM = byId(c.a) || byId(c.b);
    ctx.strokeStyle = parentM ? frameColor(parentM) : 'rgba(120,90,70,.5)';
    ctx.globalAlpha = .95;
    if (a2 && b2){ ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
    const kids = childrenOf(c.id).filter(k=>pos[k.id]);
    if (!kids.length) return;
    const px = (pa.x + pb.x)/2;
    const pBot = pa.y + card.h/2;
    const by = pBot + 10;
    ctx.beginPath(); ctx.moveTo(px, pBot); ctx.lineTo(px, by); ctx.stroke();
    kids.forEach(k=>{
      const p = pos[k.id], kc = cardOf(k.gen);
      const rt = (p.rt !== undefined ? p.rt : p.y - kc.h/2);
      const ly = Math.max(by, rt - 13);
      ctx.beginPath();
      ctx.moveTo(px, by); ctx.lineTo(px, ly);
      ctx.moveTo(px, ly); ctx.lineTo(p.x, ly);
      ctx.moveTo(p.x, ly); ctx.lineTo(p.x, p.y - kc.h/2 - 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  });
}
let densV = 0, densN = -1;
function density(){
  const n = st.members.length;
  if (n !== densN){ densN = n; const live = alive().length; densV = live<=8 ? 0 : (live<=13 ? 1 : 2); }
  return densV;
}
function drawCompactBody(m, w, h){
  const fc = frameColor(m);
  ctx.fillStyle = fc; rr(-w/2,-h/2,w,h,Math.max(10,w*0.18)); ctx.fill();
  ctx.strokeStyle='rgba(90,60,50,.42)'; ctx.lineWidth=2.6; ctx.stroke();
  drawPortrait(m, 0, -h*0.09, w*0.29, (m._blinkUntil||0) > NOW);
  const plateH = Math.round(h*0.40);
  const plateY = h/2 - plateH - 3;
  ctx.fillStyle='rgba(255,255,255,.93)'; rr(-w/2+4, plateY, w-8, plateH, plateH*0.3); ctx.fill();
  const nS = clamp(Math.round(w*0.275), 15, 27), aS = clamp(Math.round(w*0.175), 12, 18);
  text(m.name, 0, plateY + plateH*0.33, nS, '#4a3b32');
  text(an(m.age)+' سنة', 0, plateY + plateH*0.72, aS, '#8a7566', 'center', 'normal');
  const lR = clamp(Math.round(w*0.115), 9, 14);
  ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(w/2-lR-2, -h/2+lR+2, lR, 0, 7); ctx.fill();
  text(an(m.lv), w/2-lR-2, -h/2+lR+2, clamp(Math.round(lR*1.1), 9, 15), '#7a5a1a');
  if (!m.dead){
    const dn = st.day||0;
    const stt = pendingOf(m).length ? '#e0506a' : (m.awayUntil>dn ? '#8a5aa8' : (m.sickUntil>dn ? '#5a8aa8' : null));
    if (stt){
      ctx.fillStyle=stt; ctx.beginPath(); ctx.arc(-w/2+lR+2, -h/2+lR+2, lR, 0, 7); ctx.fill();
      text('!', -w/2+lR+2, -h/2+lR+2, clamp(Math.round(lR*1.3), 10, 16), '#fff');
    }
  }
  if (m.dead){
    ctx.fillStyle='rgba(120,120,130,.62)'; rr(-w/2,-h/2,w,h,Math.max(10,w*0.18)); ctx.fill();
    ctx.fillStyle='rgba(70,70,85,.92)'; rr(-w/2+4, plateY, w-8, plateH, plateH*0.3); ctx.fill();
    text('رحمه الله', 0, plateY+plateH*0.5, clamp(Math.round(w*0.17),12,19), '#f0f0f5');
  } else if (m.grief){
    ctx.fillStyle='rgba(90,110,170,.9)'; ctx.beginPath(); ctx.arc(-w/2+lR+2, h/2-lR-2, lR*0.9, 0, 7); ctx.fill();
  }
}
function drawCard(m, i){
  const p = pos[m.id]; if (!p) return;
  const card = cardOf(m.gen);
  const rs = rowScale[m.gen] || 1;
  const w = card.w*rs, h = card.h*rs;
  const bob = Math.sin(NOW*1.5 + i*1.7) * 3.5;
  const y = p.y + bob;
  const born = m.bornT!==undefined ? clamp((NOW-m.bornT)/0.6,0,1) : 1;
  const sc = 0.35 + 0.65*born;
  ctx.save(); ctx.translate(p.x, y); ctx.scale(sc, sc);
  const fc = frameColor(m);
  ctx.fillStyle = fc; rr(-w/2,-h/2,w,h,Math.max(12, w*0.16)); ctx.fill();
  const dens = density();
  if (dens>=1){ drawCompactBody(m, w, h); ctx.restore(); hit.cards.push({ id:m.id, x:p.x, y, w, h }); return; }
  ctx.strokeStyle='rgba(90,60,50,.42)'; ctx.lineWidth=3.5; ctx.stroke();
  if (dens===0){ ctx.fillStyle='rgba(255,255,255,.6)'; rr(-w/2+6,-h/2+6,w-12,h-12,Math.max(9,w*0.13)); ctx.fill(); }
  const blink = (m._blinkUntil||0) > NOW;
  const nameSize = clamp(Math.round(w*0.185), 15, 26);
  const ageSize = clamp(Math.round(w*0.145), 12, 19);
  const lvH = w*0.21;
  drawPortrait(m, 0, -h*0.26, w*0.27, blink);
  const plateH = nameSize + ageSize + 10;
  const plateY = h/2 - (lvH*0.9 + 8) - 12 - plateH;
  const ageTxt = an(m.age)+' سنة'+statusSuffix(m);
  ctx.font = 'bold '+nameSize+'px "Segoe UI", Tahoma, Arial, sans-serif';
  const nameW = ctx.measureText(m.name).width;
  ctx.font = ageSize+'px "Segoe UI", Tahoma, Arial, sans-serif';
  const plateW = Math.min(w-12, Math.max(nameW, ctx.measureText(ageTxt).width) + 22);
  ctx.fillStyle='rgba(255,255,255,.9)'; rr(-plateW/2, plateY, plateW, plateH, plateH*0.34); ctx.fill();
  text(m.name, 0, plateY + 4 + nameSize/2, nameSize, '#4a3b32');
  fitText(ageTxt, 0, plateY + nameSize + 3 + ageSize/2, ageSize, '#8a7566', 'center', plateW-12);
  const lvTxt = an(m.lv);
  ctx.font = 'bold '+Math.round(ageSize*1.05)+'px "Segoe UI", Tahoma, Arial, sans-serif';
  const lvW = Math.max(w*0.24, ctx.measureText(lvTxt).width + 16);
  ctx.fillStyle='#f5c85e'; rr(w/2-6-lvW, -h/2+6, lvW, lvH, lvH/2); ctx.fill();
  text(lvTxt, w/2-6-lvW/2, -h/2+6+lvH/2, Math.round(ageSize*1.05), '#7a5a1a');
  const stgCard = stageOf(m.age).id;
  if (dens===0 && !m.job && (stgCard==='baby' || stgCard==='child' || stgCard==='teen')){
    const jn = m.gender==='f' ? 'بنت' : 'ولد';
    ctx.font = 'bold '+Math.round(ageSize*0.9)+'px "Segoe UI", Tahoma, Arial, sans-serif';
    const jw = Math.min(w*0.62, ctx.measureText(jn).width + 22);
    const jy = h/2 - lvH*0.86 - 14;
    ctx.fillStyle = m.gender==='f' ? 'rgba(255,214,228,.95)' : 'rgba(206,230,255,.95)';
    rr(-w/2+10, jy, jw, lvH*0.8, lvH*0.4); ctx.fill();
    text(jn, -w/2+10+jw/2, jy+lvH*0.4, Math.round(ageSize*0.9), m.gender==='f' ? '#a04a68' : '#3f5f8a');
  }
  if (!m.dead){
    const dn = st.day||0;
    const tg = pendingOf(m).length ? ['قرار','#e0506a'] : (m.awayUntil>dn ? ['مخطوف','#8a5aa8'] : (m.sickUntil>dn ? ['تعبان','#5a8aa8'] : null));
    if (tg){
      ctx.font = 'bold '+Math.round(ageSize*0.85)+'px "Segoe UI", Tahoma, Arial, sans-serif';
      const tw = ctx.measureText(tg[0]).width + 14;
      ctx.fillStyle = tg[1]; rr(-w/2+6, -h/2+6, tw, lvH*0.8, lvH*0.4); ctx.fill();
      text(tg[0], -w/2+6+tw/2, -h/2+6+lvH*0.4, Math.round(ageSize*0.85), '#fff');
    }
  }
  if (dens<2 && m.job && JOBS[m.job] && !m.dead){
    const jn = JOBS[m.job].name;
    ctx.font = 'bold '+Math.round(ageSize*0.9)+'px "Segoe UI", Tahoma, Arial, sans-serif';
    const jw = Math.min(w*0.62, ctx.measureText(jn).width + 16);
    const jy = h/2 - lvH*0.86 - 14;
    ctx.fillStyle = 'rgba(255,255,255,.92)'; rr(-w/2+10, jy, jw, lvH*0.8, lvH*0.4); ctx.fill();
    text(jn, -w/2+10+jw/2, jy+lvH*0.4, Math.round(ageSize*0.9), '#5a4a3a');
  }
  if (dens===0 && !m.dead){ const hk = Math.max(4.5, w*0.036); happyHearts(w/2 - 8 - (2*(hk*2.6) + hk), h/2 - lvH*0.68, m.happy, hk); }
  if (m.dead){
    ctx.fillStyle='rgba(120,120,130,.58)'; rr(-w/2,-h/2,w,h,Math.max(12, w*0.16)); ctx.fill();
    const dn = 'رحمه الله';
    ctx.font = 'bold '+Math.round(ageSize*0.95)+'px "Segoe UI", Tahoma, Arial, sans-serif';
    const dw = Math.min(w-14, ctx.measureText(dn).width + 20);
    ctx.fillStyle='rgba(70,70,85,.9)'; rr(-dw/2, h/2-lvH*0.86-14, dw, lvH*0.8, lvH*0.4); ctx.fill();
    text(dn, 0, h/2-lvH*0.86-14+lvH*0.4, Math.round(ageSize*0.95), '#f0f0f5');
  } else if (m.grief){
    const dn = 'حزين';
    ctx.font = 'bold '+Math.round(ageSize*0.95)+'px "Segoe UI", Tahoma, Arial, sans-serif';
    const dw = Math.min(w-14, ctx.measureText(dn).width + 20);
    ctx.fillStyle='rgba(120,135,170,.92)'; rr(w/2-dw-6, h/2-lvH*0.86-6, dw, lvH*0.8, lvH*0.4); ctx.fill();
    text(dn, w/2-dw/2-6, h/2-lvH*0.86-6+lvH*0.4, Math.round(ageSize*0.95), '#fff');
  }
  ctx.restore();
  hit.cards.push({ id:m.id, x:p.x, y, w, h });
}
const GEN_LABEL = ['الجيل الأول','الجيل الثاني','الجيل الثالث','الجيل الرابع','الجيل الخامس'];
function drawGenLabels(){
  if (density()>=1) return;
  const rows = {};
  st.members.forEach(m=>{ const p = pos[m.id]; if (!p) return; rows[m.gen] = Math.min(rows[m.gen]===undefined?1e9:rows[m.gen], p.y); });
  Object.keys(rows).map(Number).sort((a,b)=>a-b).forEach(g=>{
    const y = rows[g];
    if (y > 1150 || y < 250) return;
    const lb = GEN_LABEL[Math.min(g, GEN_LABEL.length-1)];
    ctx.font = 'bold 14px "Segoe UI", Tahoma, Arial, sans-serif';
    const lw = Math.min(GEN_MARGIN-14, ctx.measureText(lb).width + 22);
    const xr = (view.minX || 116) - 10;
    ctx.fillStyle = 'rgba(255,252,244,.9)'; rr(xr-lw, y-13, lw, 26, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,70,.2)'; ctx.lineWidth = 1.5; ctx.stroke();
    fitText(lb, xr - lw/2, y, 14, '#8a7360', 'center', lw-10);
  });
}
function drawTree(){
  hit.cards.length = 0;
  drawGenLabels();
  drawConnectors();
  st.members.forEach((m,i)=>drawCard(m,i));
  drawMoment();
}

/* ---------- hud ---------- */
function drawHud(){
  hit.tabs.length = 0; hit.gift = null; hit.legacy = null; hit.dec = null; hit.home = null; hit.staffBtn = null;
  // top bar
  ctx.fillStyle='rgba(255,252,244,.94)'; rr(18,12,W-36,78,34); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.28)'; ctx.lineWidth=2.5; ctx.stroke();
  coinIcon(672,51,19); fitText((st.coins<0?'−':'')+fmt(Math.abs(st.coins)), 646, 51, 26, st.coins<0?'#c0392b':'#7a5a1a', 'right', 102);
  if (st.coins < 0) text('دين', 596, 78, 15, '#c0392b', 'right', 'normal');
  gemIcon(548,51,17); fitText(an(st.gems), 524, 51, 26, '#2e6a8a', 'right', 104);
  crownIcon(428,51,15); fitText(an(st.crowns), 402, 51, 26, '#8a6420', 'right', 158);
  ctx.fillStyle='#cdb8ec'; rr(34,24,196,54,26); ctx.fill();
  text('لفل '+an(playerLv()), 132, 42, 22, '#4a3a78');
  text(playerTitle(), 132, 64, 18, '#5a4a88', 'center', 'normal');
  // wealth bar
  ctx.fillStyle='rgba(255,252,244,.94)'; rr(18,96,W-36,66,30); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.22)'; ctx.lineWidth=2.5; ctx.stroke();
  text('ثروة العيلة', 686, 114, 18, '#8a7566', 'right', 'normal');
  fitText(fmt(wealth()), 686, 140, 30, '#7a5a1a', 'right', 400);
  const inc = totalRate();
  ctx.fillStyle = inc < 0 ? '#f6c9c9' : '#a9dfc0'; rr(34,108,190,42,21); ctx.fill();
  fitText((inc<0?'−':'+')+fmt(Math.abs(inc))+' / ث', 129, 129, 22, inc < 0 ? '#9c2f2f' : '#2e5a40', 'center', 168);
  // goal ribbon
  const goal = nextGoal();
  const upk = upkeepDaily();
  if (st.coins < 0){
    ctx.fillStyle='#f6c9c9'; rr(18,168,W-36,52,26); ctx.fill();
    ctx.strokeStyle='rgba(190,60,60,.4)'; ctx.lineWidth=2.5; ctx.stroke();
    fitText('العيلة في دين '+fmt(-st.coins)+' · باقي '+an(Math.max(0,3-(st.debtDays||0)))+' يوم', W/2, 194, 21, '#9c2f2f', 'center', 620);
  } else if (inc < 0){
    ctx.fillStyle='#fbe6bd'; rr(18,168,W-36,52,26); ctx.fill();
    ctx.strokeStyle='rgba(180,130,40,.4)'; ctx.lineWidth=2.5; ctx.stroke();
    fitText('العيلة بتخسر '+fmt(Math.abs(inc))+' / ث لحد ما الولاد يكبروا ويشتغلوا', W/2, 194, 20, '#8a5f1a', 'center', 620);
  } else if (st.coins < upk*1.5){
    ctx.fillStyle='#fbe6bd'; rr(18,168,W-36,52,26); ctx.fill();
    ctx.strokeStyle='rgba(180,130,40,.4)'; ctx.lineWidth=2.5; ctx.stroke();
    fitText('مصاريف البيت النهاردة '+fmt(upk)+' · معاك '+fmt(st.coins), W/2, 194, 21, '#8a5f1a', 'center', 620);
  } else {
  ctx.fillStyle='rgba(255,252,244,.9)'; rr(18,168,W-36,52,26); ctx.fill();
  if (goal){
    const p = clamp(st.coins/goal.price,0,1);
    ctx.fillStyle='#ef7d9b'; rr(26,176,(W-52)*p,36,18); ctx.fill();
    fitText('بنجمع لـ: '+goal.label+' ('+fmt(goal.price)+')', W/2, 194, 21, p>0.55?'#fff':'#7a5a4a', 'center', 620);
  } else text('العيلة وصلت لأعلى حاجة!', W/2, 194, 21, '#7a5a4a');
  }
  // gift button
  const gx=676, gy=262;
  hit.gift = {x:gx, y:gy, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(gx,gy,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#8ed7f5'; rr(gx-15,gy-2,30,20,5); ctx.fill();
  ctx.fillStyle='#5aa8cf'; rr(gx-19,gy-12,38,11,5); ctx.fill();
  ctx.strokeStyle='#3f88ad'; ctx.lineWidth=2.5; ctx.strokeRect(gx-15,gy-2,30,20);
  // family legacy book button
  const lx=676, ly=352;
  const dx2=676, dy2=442; hit.dec = {x:dx2, y:dy2, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(dx2,dy2,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#f5dfa8'; rr(dx2-16,dy2-18,32,32,6); ctx.fill();
  ctx.strokeStyle='#b08a30'; ctx.lineWidth=2.5; ctx.strokeRect(dx2-16,dy2-18,32,32);
  ctx.fillStyle='#b08a30'; ctx.fillRect(dx2-9,dy2-9,18,3); ctx.fillRect(dx2-9,dy2-2,18,3); ctx.fillRect(dx2-9,dy2+5,12,3);
  text('قرار', dx2, dy2+26, 13, '#7a5a1a');
  const np = (st.pending||[]).length;
  if (np){ ctx.fillStyle='#e0506a'; ctx.beginPath(); ctx.arc(dx2+24,dy2-24,13,0,7); ctx.fill(); text(an(np), dx2+24, dy2-23, 15, '#fff'); }
  const tx3=676, ty3=532;
  hit.treasure = {x:tx3, y:ty3, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(tx3,ty3,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#c9952c'; rr(tx3-20,ty3-12,40,26,6); ctx.fill();
  ctx.fillStyle='#f5c85e'; rr(tx3-20,ty3-20,40,12,6); ctx.fill();
  ctx.strokeStyle='#8a5f1a'; ctx.lineWidth=2.5; ctx.strokeRect(tx3-20,ty3-12,40,26);
  text('الكنز', tx3, ty3+25, 13, '#8a5f1a');
  hit.legacy = {x:lx, y:ly, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(lx,ly,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#cdb8ec'; rr(lx-17,ly-17,34,28,4); ctx.fill();
  ctx.strokeStyle='#6a56a0'; ctx.lineWidth=2.5; ctx.strokeRect(lx-17,ly-17,34,28);
  ctx.beginPath(); ctx.moveTo(lx,ly-17); ctx.lineTo(lx,ly+11); ctx.stroke();
  text('الإرث', lx, ly+25, 13, '#5a4a88');
  // home / house button (left edge)
  const hx2=44, hy2=262;
  hit.home = {x:hx2, y:hy2, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(hx2,hy2,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#f7ecdc'; rr(hx2-20,hy2-6,40,26,5); ctx.fill();
  ctx.strokeStyle='rgba(90,60,45,.55)'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='#cf8f6d'; ctx.beginPath();
  ctx.moveTo(hx2-25,hy2-4); ctx.lineTo(hx2,hy2-26); ctx.lineTo(hx2+25,hy2-4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#b06a1e'; rr(hx2-6,hy2+6,12,14,2); ctx.fill();
  text('البيت', hx2, hy2+25, 13, '#7a5a4a');
  if (st.guest){ ctx.fillStyle='#e0506a'; ctx.beginPath(); ctx.arc(hx2+24,hy2-24,13,0,7); ctx.fill(); text('!', hx2+24, hy2-23, 16, '#fff'); }
  // hire staff button (left edge)
  const sx2=44, sy2=352;
  hit.staffBtn = {x:sx2, y:sy2, r:34};
  ctx.fillStyle='rgba(255,252,244,.96)'; ctx.beginPath(); ctx.arc(sx2,sy2,34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#8ed7f5'; rr(sx2-17,sy2-4,34,22,6); ctx.fill();
  ctx.strokeStyle='#3f88ad'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='#fffaf0'; rr(sx2-9,sy2+2,18,14,4); ctx.fill();
  ctx.fillStyle='#f7d9c4'; ctx.beginPath(); ctx.arc(sx2,sy2-18,12,0,7); ctx.fill();
  ctx.strokeStyle='rgba(120,80,60,.5)'; ctx.lineWidth=2; ctx.stroke();
  ctx.fillStyle='#5a4030'; ctx.beginPath(); ctx.arc(sx2,sy2-21,12,Math.PI*1.02,Math.PI*1.98); ctx.fill();
  text('خدم', sx2, sy2+25, 13, '#3f88ad');
  const nsv = (st.servants||[]).length;
  if (nsv){ ctx.fillStyle='#5aa8cf'; ctx.beginPath(); ctx.arc(sx2+24,sy2-24,13,0,7); ctx.fill(); text(an(nsv), sx2+24, sy2-23, 15, '#fff'); }
  const today = new Date().toDateString();
  if (!(st.daily.date===today && st.daily.claimed)){
    ctx.fillStyle='#e04848'; ctx.beginPath(); ctx.arc(gx+22,gy-22,12,0,7); ctx.fill();
    text('!', gx+22, gy-21, 20, '#fff'); }
  // bottom tabs
  const tabs = [
    {id:'tree', label:'العيلة'},
    {id:'village', label:'القرية'},
    {id:'shop', label:'المحل'},
    {id:'story', label:'القصة'},
    {id:'set',  label:'إعدادات'},
  ];
  ctx.fillStyle='rgba(255,252,244,.96)'; rr(14,1180,W-28,86,30); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.25)'; ctx.lineWidth=2.5; ctx.stroke();
  tabs.forEach((t,i)=>{
    const tw = (W-28)/tabs.length;
    const cx = 14 + tw*i + tw/2, cy = 1218;
    const active = ui.tab===t.id;
    if (active){ ctx.fillStyle='rgba(191,232,216,.85)'; rr(cx-tw/2+10, 1190, tw-20, 66, 22); ctx.fill(); }
    ctx.strokeStyle = active ? '#3f6a58' : '#8a7566'; ctx.lineWidth = 3.2;
    if (t.id==='village'){ ctx.beginPath(); ctx.moveTo(cx-14,cy+2); ctx.lineTo(cx,cy-12); ctx.lineTo(cx+14,cy+2); ctx.stroke();
      ctx.beginPath(); ctx.rect(cx-10,cy+2,20,12); ctx.stroke(); }
    else if (t.id==='tree'){ ctx.beginPath(); ctx.arc(cx,cy-14,8,0,7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx-14,cy+8); ctx.lineTo(cx-14,cy); ctx.lineTo(cx+14,cy); ctx.lineTo(cx+14,cy+8); ctx.stroke(); }
    else if (t.id==='shop'){ ctx.beginPath(); ctx.moveTo(cx-13,cy-10); ctx.lineTo(cx+13,cy-10); ctx.lineTo(cx+10,cy+12); ctx.lineTo(cx-10,cy+12); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx,cy-10,6,Math.PI,0); ctx.stroke(); }
    else if (t.id==='story'){ ctx.beginPath(); ctx.moveTo(cx,cy-12); ctx.lineTo(cx,cy+10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx,cy-12); ctx.quadraticCurveTo(cx-14,cy-14,cx-14,cy-2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx,cy-12); ctx.quadraticCurveTo(cx+14,cy-14,cx+14,cy-2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(cx,cy,10,0,7); ctx.stroke();
      for(let g=0;g<8;g++){ const ga=g*Math.PI/4; ctx.beginPath(); ctx.moveTo(cx+Math.cos(ga)*10,cy+Math.sin(ga)*10); ctx.lineTo(cx+Math.cos(ga)*15,cy+Math.sin(ga)*15); ctx.stroke(); } }
    text(t.label, cx, cy+32, 17, active?'#3f6a58':'#6a5546', 'center', active?'bold':'normal');
    hit.tabs.push({id:t.id, x:cx, y:cy, w:tw});
  });
  if (storyReady()){ ctx.fillStyle='#e04848'; ctx.beginPath(); ctx.arc(14+(W-28)*0.75+34, 1198, 9,0,7); ctx.fill(); }
}

/* ---------- particles ---------- */
function drawParts(){
  for (let i=parts.length-1;i>=0;i--){ const p=parts[i]; p.age+=1/60; const t=p.age/p.dur;
    if (t>=1){ parts.splice(i,1); continue; }
    if (p.t==='coin'){ const e=t*t*(3-2*t); const x=p.sx+(p.tx-p.sx)*e, y=p.sy+(p.ty-p.sy)*e - Math.sin(t*Math.PI)*110; coinIcon(x,y,15*(1-t*.3)); }
    else if (p.t==='heart'){ ctx.globalAlpha=1-t; ctx.fillStyle='#ef7d9b'; const hx=p.x+p.vx*t, hy=p.y+p.vy*t;
      ctx.beginPath(); ctx.arc(hx-6,hy-3,7,0,7); ctx.arc(hx+6,hy-3,7,0,7); ctx.lineTo(hx,hy+12); ctx.fill(); ctx.globalAlpha=1; }
    else if (p.t==='conf'){ ctx.globalAlpha=1-t*.6; ctx.fillStyle=p.c; ctx.save(); ctx.translate(p.x+p.vx*t, p.y+p.vy*t+t*t*170); ctx.rotate(p.rot+t*5); ctx.fillRect(-7,-5,14,10); ctx.restore(); ctx.globalAlpha=1; }
    else if (p.t==='star'){ ctx.globalAlpha=1-t; ctx.fillStyle='#fff3b0'; const s2=10*(1-t);
      ctx.save(); ctx.translate(p.x,p.y-t*40); ctx.rotate(t*3); ctx.fillRect(-s2/2,-s2/2,s2,s2); ctx.restore(); ctx.globalAlpha=1; }
  }
  if (toasts.length){
    const t2 = toasts[0]; t2.age += 1/60;
    if (t2.age > 1.9){ toasts.shift(); }
    else {
      const a = t2.age<.18 ? t2.age/.18 : t2.age>1.5 ? (1.9-t2.age)/.4 : 1;
      ctx.globalAlpha = a;
      ctx.fillStyle='rgba(74,59,50,.93)'; rr(120,232,480,50,25); ctx.fill();
      text(t2.msg, 360, 257, 22, '#fff8ee');
      ctx.globalAlpha = 1;
    }
  }
}

/* ---------- sheet frame ---------- */
function wrapText(s2, x, y, size, color, maxW, lh){
  ctx.direction='rtl'; ctx.fillStyle=color||'#4a3b32';
  ctx.font='bold '+size+'px "Segoe UI", Tahoma, Arial, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  const words = String(s2).split(/\s+/); const lines = []; let cur = '';
  words.forEach(w=>{ const t = cur ? cur+' '+w : w; if (cur && ctx.measureText(t).width > maxW){ lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  const y0 = y - (lines.length-1)*lh/2;
  lines.forEach((ln,i)=>ctx.fillText(ln, x, y0+i*lh));
}
function drawPopupFrame(title, h, ribbon){
  ui.sheetAnim = clamp(ui.sheetAnim + 1/8, 0, 1);
  const e = 1-Math.pow(1-ui.sheetAnim,3);
  ctx.fillStyle='rgba(34,26,22,'+(0.78*e)+')'; ctx.fillRect(0,0,W,H);
  const pw = 620, px = W/2, py = 636 - h/2 + (1-e)*30;
  ctx.fillStyle='rgba(90,60,40,.16)'; rr(px-pw/2+4, py+14, pw, h, 38); ctx.fill();
  ctx.fillStyle='#fff8ee'; rr(px-pw/2, py, pw, h, 38); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.4)'; ctx.lineWidth=4; ctx.stroke();
  const rw = 330, rh = 62;
  ctx.fillStyle = ribbon || '#f7c9d8'; rr(px-rw/2, py-rh/2, rw, rh, 24); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=4; ctx.stroke();
  text(title, px, py+1, 27, '#5a2a3a');
  hit.close = null;
  return {px, py, pw, h};
}
function incomeLine(m){
  if (!m || m.dead) return '';
  if (m.job && JOBS[m.job]) return 'الدخل: '+fmt(rateOf(m))+' / ث';
  return 'من غير شغل دلوقتي';
}
function drawSheetFrame(title, sy, sh, quiet){
  ui.sheetAnim = clamp(ui.sheetAnim + 1/8, 0, 1);
  const ease = 1-Math.pow(1-ui.sheetAnim,3);
  if (!quiet){ ctx.fillStyle='rgba(50,40,35,'+(0.45*ease)+')'; ctx.fillRect(0,0,W,H); }
  const bx=28, bw=W-56;
  const by = H - (H-sy)*ease;
  ctx.fillStyle='#fff8ee'; rr(bx,by,bw,sh,34); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.32)'; ctx.lineWidth=4; ctx.stroke();
  ctx.fillStyle='#bfe8d8'; rr(bx+10,by+10,bw-20,62,26); ctx.fill();
  text(title, W/2, by+42, 30, '#3f6a58');
  if (!quiet){
    ctx.fillStyle='#f5b8c9'; ctx.beginPath(); ctx.arc(bx+bw-26,by-20,25,0,7); ctx.fill();
    ctx.strokeStyle='#b95d78'; ctx.lineWidth=3; ctx.stroke();
    text('×', bx+bw-26, by-19, 32, '#7a2e44');
    hit.close = {x:bx+bw-26, y:by-20, r:30};
  }
  return {bx, bw, by, sh};
}
function inRect(x,y,rx,ry,rw,rh){ return x>rx && x<rx+rw && y>ry && y<ry+rh; }


/* ---------- home / servants / wishes ---------- */
const WALK_LINES = {
  cook: ['الأكل قرب يخلص','عملت حاجة حلوة النهاردة','مين عايز ياكل؟','المطبخ نضيف','هعمل كيكة'],
  maid: ['البيت نضيف','هغسل الهدوم','فين المكنسة؟','هروق الأرض','الشغل خلص'],
  nanny: ['الولاد بيلعبوا','هذاكر معاهم','يلا نقرا حكاية','هحكي لهم حكاية','الولاد كبروا'],
  gardener: ['الورد جميل النهاردة','هسقي الزرع','الشمس حلوة','الزرع طالع','هقص الحشيش'],
};
const TALK_GENERIC = ['صباح الخير','الجو حلو النهاردة','ربنا يخلي العيلة','تسلم إيدك'];
let walkers = [];
let talkNext = 0;
function syncWalkers(){
  const keep = [];
  (st.servants||[]).forEach((v,i)=>{
    let w = walkers.find(x=>x.role===v.role);
    if (!w) w = { role:v.role, u:0.14+i*0.24, dir:(i%2?1:-1), pause:rnd(0,1.4), bubble:null, until:0,
      spd:rnd(0.055,0.095), dy:rnd(-7,9) };
    keep.push(w);
  });
  walkers = keep;
}
function stepWalkers(dt){
  syncWalkers();
  walkers.forEach(w=>{
    if (w.pause > 0){ w.pause -= dt; }
    else {
      w.u += w.dir * (w.spd||0.07) * dt;
      if (w.u > 0.93){ w.u = 0.93; w.dir = -1; w.pause = rnd(1.2,2.8); }
      if (w.u < 0.07){ w.u = 0.07; w.dir = 1; w.pause = rnd(1.2,2.8); }
    }
    if (w.bubble && NOW > w.until) w.bubble = null;
  });
  if (NOW > talkNext){
    const free = walkers.filter(w=>!w.bubble);
    if (free.length){
      const w = pick(free);
      w.bubble = pick((WALK_LINES[w.role]||[]).concat(TALK_GENERIC));
      w.until = NOW + 3.8;
      talkNext = NOW + rnd(3.5,6.5);
    } else talkNext = NOW + 1.5;
  }
}
function drawWalkerBubble(txt, x, y, k){
  ctx.font = 'bold '+Math.round(17*k)+'px "Segoe UI", Tahoma, Arial, sans-serif';
  const tw = Math.min(196*k, ctx.measureText(txt).width + 28*k);
  const bh = 34*k;
  ctx.fillStyle='rgba(255,255,255,.97)'; rr(x-tw/2, y-bh, tw, bh, bh*0.45); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.97)';
  ctx.beginPath(); ctx.moveTo(x-8*k, y-1); ctx.lineTo(x+8*k, y-1); ctx.lineTo(x, y+10*k); ctx.closePath(); ctx.fill();
  fitText(txt, x, y-bh/2, 17*k, '#4a3b32', 'center', tw-16*k);
}
function drawWalkers(k, mapX, baseY){
  syncWalkers();
  walkers.forEach(w=>{
    const x = mapX(w.u);
    const y = baseY + (w.dy||0);
    const bob = Math.abs(Math.sin(NOW*6 + w.u*9)) * 2.5;
    drawServantFigure(w.role, x, y - bob, k);
    if (w.bubble) drawWalkerBubble(w.bubble, x, y - 100*k, k);
  });
}
function drawServantFigure(roleId, x, y, k){
  k = k || 1;
  const r = ROLES.find(v=>v.id===roleId) || ROLES[0];
  ctx.fillStyle='rgba(90,70,55,.13)'; ctx.beginPath(); ctx.arc(x, y, 21*k, 0, 7); ctx.fill();
  ctx.fillStyle='#f7d9c4';
  rr(x-11*k, y-24*k, 8*k, 22*k, 4*k); ctx.fill();
  rr(x+3*k,  y-24*k, 8*k, 22*k, 4*k); ctx.fill();
  ctx.fillStyle='#f7d9c4';
  rr(x-26*k, y-62*k, 9*k, 26*k, 4*k); ctx.fill();
  rr(x+17*k, y-62*k, 9*k, 26*k, 4*k); ctx.fill();
  ctx.fillStyle=r.c1; rr(x-19*k, y-66*k, 38*k, 46*k, 13*k); ctx.fill();
  ctx.strokeStyle=r.c2; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='#fffaf0'; rr(x-12*k, y-52*k, 24*k, 28*k, 8*k); ctx.fill();
  ctx.fillStyle='#f7d9c4'; ctx.beginPath(); ctx.arc(x, y-80*k, 18*k, 0, 7); ctx.fill();
  ctx.strokeStyle='rgba(120,80,60,.45)'; ctx.lineWidth=2; ctx.stroke();
  ctx.fillStyle='#5a4030'; ctx.beginPath(); ctx.arc(x, y-83*k, 18*k, Math.PI*1.03, Math.PI*1.97); ctx.fill();
  ctx.fillStyle='#4a3b32';
  ctx.beginPath(); ctx.arc(x-6*k, y-79*k, 2.3*k, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x+6*k, y-79*k, 2.3*k, 0, 7); ctx.fill();
  ctx.strokeStyle='#a76a55'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(x, y-74*k, 5.5*k, 0.2*Math.PI, 0.8*Math.PI); ctx.stroke();
  if (roleId==='cook'){
    ctx.fillStyle='#fffaf0'; ctx.strokeStyle='rgba(120,90,70,.4)'; ctx.lineWidth=2;
    rr(x-15*k, y-104*k, 30*k, 15*k, 7*k); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y-104*k, 13*k, Math.PI, 0); ctx.fill(); ctx.stroke();
  } else if (roleId==='nanny'){
    ctx.fillStyle='#f5b8c9'; ctx.beginPath(); ctx.arc(x-12*k, y-93*k, 7*k, 0, 7); ctx.fill();
    ctx.fillStyle='#fff2f7'; ctx.beginPath(); ctx.arc(x-12*k, y-93*k, 3*k, 0, 7); ctx.fill();
  } else if (roleId==='gardener'){
    ctx.fillStyle='#e8d08a'; ctx.strokeStyle='rgba(120,90,70,.4)'; ctx.lineWidth=2;
    rr(x-26*k, y-94*k, 52*k, 9*k, 4*k); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y-96*k, 15*k, Math.PI, 0); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle='#fffaf0'; ctx.strokeStyle='rgba(120,90,70,.4)'; ctx.lineWidth=2;
    rr(x-17*k, y-96*k, 34*k, 10*k, 5*k); ctx.fill(); ctx.stroke();
  }
}
function drawGuestFigure(x, y, k){
  k = k || 1;
  ctx.fillStyle='rgba(90,70,55,.13)'; ctx.beginPath(); ctx.arc(x, y, 23*k, 0, 7); ctx.fill();
  ctx.fillStyle='#f7d9c4';
  rr(x-11*k, y-24*k, 8*k, 22*k, 4*k); ctx.fill();
  rr(x+3*k,  y-24*k, 8*k, 22*k, 4*k); ctx.fill();
  ctx.fillStyle='#f7d9c4';
  rr(x-28*k, y-64*k, 9*k, 26*k, 4*k); ctx.fill();
  rr(x+19*k, y-64*k, 9*k, 26*k, 4*k); ctx.fill();
  ctx.fillStyle='#c9a6ea'; rr(x-21*k, y-68*k, 42*k, 48*k, 14*k); ctx.fill();
  ctx.strokeStyle='#6a56a0'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='#f7d9c4'; ctx.beginPath(); ctx.arc(x, y-82*k, 18*k, 0, 7); ctx.fill();
  ctx.strokeStyle='rgba(120,80,60,.45)'; ctx.lineWidth=2; ctx.stroke();
  ctx.fillStyle='#3f3028'; ctx.beginPath(); ctx.arc(x, y-85*k, 18*k, Math.PI*1.03, Math.PI*1.97); ctx.fill();
  ctx.fillStyle='#4a3b32';
  ctx.beginPath(); ctx.arc(x-6*k, y-81*k, 2.3*k, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x+6*k, y-81*k, 2.3*k, 0, 7); ctx.fill();
  ctx.strokeStyle='#a76a55'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(x, y-76*k, 5.5*k, 0.2*Math.PI, 0.8*Math.PI); ctx.stroke();
  ctx.fillStyle='#ef9db0'; rr(x+24*k, y-52*k, 21*k, 19*k, 4*k); ctx.fill();
  ctx.strokeStyle='#b95d78'; ctx.lineWidth=2; ctx.strokeRect(x+24*k, y-52*k, 21*k, 19*k);
  ctx.fillStyle='#fff2f7'; ctx.fillRect(x+32*k, y-52*k, 4*k, 19*k);
}
function drawWishTreeArt(x, y, k){
  k = k || 1;
  ctx.fillStyle='#a2734a';
  ctx.beginPath();
  ctx.moveTo(x-11*k, y); ctx.lineTo(x-7*k, y-80*k); ctx.lineTo(x+7*k, y-80*k); ctx.lineTo(x+11*k, y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#7a5230'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.strokeStyle='#a2734a'; ctx.lineWidth=6*k; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x-2*k, y-56*k); ctx.lineTo(x-30*k, y-88*k); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x+2*k, y-60*k); ctx.lineTo(x+32*k, y-92*k); ctx.stroke();
  ctx.lineCap='butt';
  const blobs=[[0,-114,38],[-32,-94,26],[32,-98,26],[-20,-138,25],[18,-136,25],[0,-90,30]];
  ctx.fillStyle='#f7c3d6';
  blobs.forEach(b=>{ ctx.beginPath(); ctx.arc(x+b[0]*k, y+b[1]*k, b[2]*k, 0, 7); ctx.fill(); });
  ctx.fillStyle='#ffd9e6';
  blobs.forEach(b=>{ ctx.beginPath(); ctx.arc(x+(b[0]-7)*k, y+(b[1]-9)*k, b[2]*0.48*k, 0, 7); ctx.fill(); });
  ctx.fillStyle='#fff2f7';
  [[-48,-120,6],[46,-126,5],[6,-156,5],[-26,-72,4],[32,-66,4]].forEach(pp=>{
    ctx.beginPath(); ctx.arc(x+pp[0]*k, y+pp[1]*k, pp[2]*k, 0, 7); ctx.fill();
  });
  const cols=['#8ed7f5','#f5c85e','#c9a6ea','#8ecf7a'];
  for (let i=0;i<4;i++){
    const rx2 = x + (i-1.5)*19*k;
    const top = y - (74 - (i%2 ? 5 : 0))*k;
    ctx.strokeStyle='rgba(140,110,100,.45)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(rx2, top-11*k); ctx.lineTo(rx2, top); ctx.stroke();
    ctx.fillStyle=cols[i]; rr(rx2-5*k, top, 10*k, 22*k, 3*k); ctx.fill();
    ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(rx2, top+26*k, 4.5*k, 0, 7); ctx.fill();
  }
}
function drawHomeSheet(){
  const {bx,bw,by} = drawSheetFrame('البيت', 118, 926);
  hit.rows.length = 0;
  const sx = bx+14, sw = bw-28;
  ctx.fillStyle='#d8eef9'; rr(sx, by+80, sw, 420, 26); ctx.fill();
  ctx.fillStyle='#ffe9a8'; ctx.beginPath(); ctx.arc(sx+sw-64, by+140, 32, 0, 7); ctx.fill();
  ctx.fillStyle='#fffdf8';
  [[sx+96,by+152,28],[sx+126,by+144,22],[sx+70,by+148,19]].forEach(c=>{ ctx.beginPath(); ctx.arc(c[0],c[1],c[2],0,7); ctx.fill(); });
  ctx.fillStyle='#bfe0b8'; rr(sx, by+366, sw, 134, 22); ctx.fill();
  ctx.fillStyle='rgba(150,185,120,.35)'; rr(sx+10, by+452, sw-20, 40, 20); ctx.fill();
  const gy = by+446, hx = bx+bw/2;
  ctx.fillStyle='#f7ecdc'; rr(hx-150, gy-186, 300, 186, 12); ctx.fill();
  ctx.strokeStyle='rgba(90,60,45,.5)'; ctx.lineWidth=4; ctx.stroke();
  ctx.fillStyle='#c98a6a'; rr(hx+92, gy-286, 32, 62, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#cf8f6d'; ctx.beginPath();
  ctx.moveTo(hx-182, gy-180); ctx.lineTo(hx, gy-294); ctx.lineTo(hx+182, gy-180); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#b06a1e'; rr(hx-40, gy-96, 80, 96, 10); ctx.fill();
  ctx.strokeStyle='rgba(90,60,45,.5)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#f5c85e'; ctx.beginPath(); ctx.arc(hx+23, gy-48, 5, 0, 7); ctx.fill();
  ctx.fillStyle='#f8d98a'; ctx.strokeStyle='rgba(90,60,45,.45)'; ctx.lineWidth=3;
  rr(hx-126, gy-158, 66, 58, 8); ctx.fill(); ctx.stroke();
  rr(hx+60, gy-158, 66, 58, 8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='rgba(90,60,45,.28)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(hx-93, gy-158); ctx.lineTo(hx-93, gy-100); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx+93, gy-158); ctx.lineTo(hx+93, gy-100); ctx.stroke();
  drawWishTreeArt(sx+74, gy+18, 0.92);
  const sv = (st.servants||[]).slice(0, maxServants());
  if (sv.length){
    drawWalkers(0.9, u=>sx+120 + u*(sw-240), by+486);
  } else {
    ctx.fillStyle='rgba(255,255,255,.7)'; rr(hx-150, by+440, 300, 40, 12); ctx.fill();
    text('مفيش خدم في البيت لسه', hx, by+460, 19, '#6a5546');
  }
  if (st.guest) drawGuestFigure(sx+sw-72, gy+16, 0.9);
  const nsv = (st.servants||[]).length;
  const statusTxt = nsv ? ('الخدم: '+an(nsv)+' من '+an(maxServants())+' · أجرهم '+fmt(servantsWage())+' في اليوم')
    : ('مفيش خدم لسه · البيت ده بياخد '+an(maxServants()));
  fitText(statusTxt, W/2, by+534, 19, '#6a5546', 'center', bw-80);
  const bwd = bw-44, bxx = bx+22;
  // wish tree row
  let ry = by+556;
  ctx.fillStyle='#fdeaf2'; rr(bxx, ry, bwd, 78, 20); ctx.fill();
  ctx.strokeStyle='rgba(180,110,145,.45)'; ctx.lineWidth=3; ctx.stroke();
  hit.rows.push({id:'home_wish', x:bxx, y:ry, w:bwd, h:78});
  text('شجرة الأمنيات', W/2, ry+40, 25, '#8a3f60');
  // staff row
  ry = by+644;
  ctx.fillStyle='#e8f6fb'; rr(bxx, ry, bwd, 78, 20); ctx.fill();
  ctx.strokeStyle='rgba(60,130,160,.45)'; ctx.lineWidth=3; ctx.stroke();
  hit.rows.push({id:'home_staff', x:bxx, y:ry, w:bwd, h:78});
  text('وظّف خدم للبيت', W/2, ry+40, 25, '#2e6a8a');
  // guest
  const gy2 = by+738;
  if (st.guest){
    ctx.fillStyle='#f3eefc'; rr(bxx, gy2, bwd, 132, 22); ctx.fill();
    ctx.strokeStyle='rgba(120,90,170,.45)'; ctx.lineWidth=3; ctx.stroke();
    fitText('على الباب: '+st.guest.name, W/2, gy2+34, 24, '#5a4a88', 'center', bwd-40);
    const hb = (bwd-36)/2;
    ctx.fillStyle='#8ecf7a'; rr(bxx+12, gy2+62, hb, 58, 16); ctx.fill();
    ctx.strokeStyle='#3f7a30'; ctx.lineWidth=3; ctx.stroke();
    hit.rows.push({id:'home_host', x:bxx+12, y:gy2+62, w:hb, h:58});
    fitText('استضفه (٢٠٠)', bxx+12+hb/2, gy2+91, 20, '#2c5220', 'center', hb-16);
    ctx.fillStyle='#f2ddd6'; rr(bxx+24+hb, gy2+62, hb, 58, 16); ctx.fill();
    ctx.strokeStyle='rgba(150,110,95,.5)'; ctx.lineWidth=3; ctx.stroke();
    hit.rows.push({id:'home_decline', x:bxx+24+hb, y:gy2+62, w:hb, h:58});
    fitText('اعتذره', bxx+24+hb+hb/2, gy2+91, 20, '#8a5a4a', 'center', hb-16);
  } else {
    text('مفيش ضيف على الباب دلوقتي', W/2, gy2+52, 19, '#8a7566');
  }
}
function drawStaffSheet(){
  const {bx,bw,by} = drawSheetFrame('خدم البيت', 150, 890);
  hit.rows.length = 0;
  const n = (st.servants||[]).length;
  fitText('عندك '+an(n)+' من '+an(maxServants())+' · أجرهم '+fmt(servantsWage())+' في اليوم', W/2, by+94, 20, '#6a5546', 'center', bw-60);
  let y = by+120;
  const stride = 150;
  ROLES.forEach(r=>{
    const hired = hasServant(r.id);
    const cost = r.wage*2;
    ctx.fillStyle = hired ? '#eaf7ee' : '#fffaf0';
    rr(bx+16, y, bw-32, 138, 22); ctx.fill();
    ctx.strokeStyle = hired ? 'rgba(60,120,80,.4)' : 'rgba(120,90,70,.25)';
    ctx.lineWidth = 3; ctx.stroke();
    drawServantFigure(r.id, bx+bw-104, y+120, 0.84);
    text(r.name, bx+bw-176, y+44, 26, '#4a3b32', 'right');
    fitText(r.eff, bx+bw-176, y+80, 19, '#6a5546', 'right', 258);
    fitText('أجرها '+fmt(r.wage)+' في اليوم', bx+bw-176, y+110, 18, '#8a7566', 'right', 258);
    const bwd = 168, bxx = bx+30, bhy = y+42;
    if (hired){
      ctx.fillStyle='#f2ddd6'; rr(bxx, bhy, bwd, 58, 16); ctx.fill();
      ctx.strokeStyle='rgba(150,110,95,.55)'; ctx.lineWidth=3; ctx.stroke();
      hit.rows.push({id:'fire_'+r.id, x:bxx, y:bhy, w:bwd, h:58});
      text('استغنى عنها', bxx+bwd/2, bhy+29, 19, '#8a5a4a');
    } else {
      const can = st.coins >= cost && n < maxServants();
      ctx.fillStyle = can ? '#8ecf7a' : '#e6ddd4'; rr(bxx, bhy, bwd, 58, 16); ctx.fill();
      ctx.strokeStyle = can ? '#3f7a30' : 'rgba(150,130,115,.6)'; ctx.lineWidth=3; ctx.stroke();
      if (can) hit.rows.push({id:'hire_'+r.id, x:bxx, y:bhy, w:bwd, h:58});
      text('وظّفها · '+fmt(cost), bxx+bwd/2, bhy+29, 19, can ? '#2c5220' : '#9a8b80');
    }
    y += stride;
  });
  fitText('الخدم بياخدوا أجرهم كل يوم من دخل البيت. بيت أكبر = خدم أكتر.', W/2, by+772, 18, '#8a7566', 'center', bw-60);
}
function drawWishSheet(){
  const {bx,bw,by} = drawSheetFrame('شجرة الأمنيات', 210, 780);
  hit.rows.length = 0;
  drawWishTreeArt(bx+bw/2, by+300, 1.22);
  const made = (st.wishDay||0) === (st.day||0);
  fitText('أمنية واحدة كل يوم', W/2, by+96, 20, '#6a5546', 'center', bw-60);
  const list = [
    {id:'wish_health', label:'أمنية الصحة', desc:'العيلة كلها سعادة +١٠', cost:400, c1:'#eaf7ee', c2:'#3f7a30'},
    {id:'wish_baraka', label:'أمنية البركة', desc:'+٩٠٠ كوينز على طول',   cost:300, c1:'#fdf6e3', c2:'#8a6420'},
    {id:'wish_luck',   label:'أمنية الحظ',   desc:'ألماسة واحدة',        cost:600, c1:'#f3eefc', c2:'#5a4a88'},
  ];
  let y = by+338;
  list.forEach(w=>{
    ctx.fillStyle=w.c1; rr(bx+16, y, bw-32, 104, 20); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.25)'; ctx.lineWidth=3; ctx.stroke();
    text(w.label, bx+bw-40, y+36, 24, '#4a3b32', 'right');
    fitText(w.desc, bx+bw-40, y+70, 19, '#6a5546', 'right', 330);
    const bwd = 172, bxx = bx+34, bhy = y+24;
    const can = !made && st.coins >= w.cost;
    ctx.fillStyle = made ? '#e6ddd4' : (can ? '#f5c85e' : '#eee5dc');
    rr(bxx, bhy, bwd, 58, 16); ctx.fill();
    ctx.strokeStyle = made ? 'rgba(150,130,115,.6)' : (can ? '#c9962e' : 'rgba(150,130,115,.6)');
    ctx.lineWidth=3; ctx.stroke();
    if (can) hit.rows.push({id:w.id, x:bxx, y:bhy, w:bwd, h:58});
    text(made ? 'بكرة' : fmt(w.cost)+' ج', bxx+bwd/2, bhy+29, 19, can ? '#7a5a1a' : '#9a8b80');
    y += 122;
  });
  fitText(made ? 'علّقتي أمنية النهاردة · الشجرة مستنياك بكرة' : 'علّقي أمنيتك على الشجرة', W/2, y+34, 19, '#8a7566', 'center', bw-60);
}
/* ---------- member sheet ---------- */
function drawMemberSheet(){
  const m = ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheetFrame(m.name, 330, 820);
  hit.rows.length = 0;
  const stg = stageOf(m.age);
  const stat2 = memberStatus(m);
  if (stat2){
    ctx.font = 'bold 18px "Segoe UI", Tahoma, Arial, sans-serif';
    const sw2 = Math.max(84, ctx.measureText(stat2.txt).width + 30);
    ctx.fillStyle = stat2.c1; rr(bx+22, by+24, sw2, 34, 17); ctx.fill();
    ctx.strokeStyle = stat2.c2; ctx.lineWidth = 2.5; ctx.stroke();
    text(stat2.txt, bx+22+sw2/2, by+42, 18, stat2.c3);
  }
  ctx.fillStyle = frameColor(m); rr(W/2-96, by+80, 192, 192, 24); ctx.fill();
  drawPortrait(m, W/2, by+176, 82, (m._blinkUntil||0)>NOW);
  text(m.name, W/2, by+296, 31, '#4a3b32');
  const jobName = m.job && JOBS[m.job] ? JOBS[m.job].name : (stg.id==='baby'||stg.id==='child'||stg.id==='teen' ? (m.gender==='f'?'بنت':'ولد') : 'من غير شغل');
  text(stg.label+' · '+an(m.age)+' سنة · '+jobName, W/2, by+330, 20, '#6a5546', 'center', 'normal');
  if (m.dead){
    ctx.fillStyle='rgba(120,120,130,.5)'; rr(W/2-96, by+80, 192, 192, 24); ctx.fill();
    text('رحمه الله', W/2, by+380, 30, '#5a5a6a');
    text('عاش '+an(m.age)+' سنة وفضل في ذاكرة العيلة', W/2, by+430, 20, '#8a8090', 'center', 'normal');
    const spd = m.spouseId ? byId(m.spouseId) : null;
    if (spd) text('كان متجوز '+spd.name, W/2, by+470, 19, '#8a8090', 'center', 'normal');
    return;
  }
  if (m.grief) text('حزين وتعبان من بعد فراق شريكه', W/2, by+360, 17, '#6a78a8', 'center', 'normal');
  // two stats
  const statRow = (label, val, color, ry, id, gain) => {
    text(label, bx+bw-26, ry, 19, '#8a7566', 'right', 'normal');
    text(an(Math.round(val)), bx+bw-104, ry, 20, '#4a3b32', 'right');
    ctx.fillStyle='rgba(200,180,170,.35)'; rr(bx+128, ry-9, bw-266, 18, 9); ctx.fill();
    ctx.fillStyle=color; rr(bx+128, ry-9, (bw-266)*clamp(val/100,0,1), 18, 9); ctx.fill();
    const cost = trainCost(m, id==='tr_skill'?'skill':'love');
    ctx.fillStyle = st.coins>=cost ? '#a9dfc0' : '#ddd5c5';
    rr(bx+32, ry-17, 92, 34, 16); ctx.fill();
    text('تطوير +'+an(gain), bx+78, ry-1, 17, st.coins>=cost ? '#2e5a40' : '#8a8073');
    text('+'+an(gain)+' · '+fmt(cost), bx+132, ry+24, 15, st.coins>=cost ? '#8a7566' : '#b5a696', 'left', 'normal');
    hit.rows.push({id, x:bx+32, y:ry-17, w:92, h:34});
  };
  statRow('مهارة', m.skill||50, '#8ed7f5', by+356, 'tr_skill', 7);
  statRow('حب', m.love||50, '#ef7d9b', by+406, 'tr_love', 3);
  const sp = m.spouseId ? byId(m.spouseId) : null;
  const kids = kidsOfAll(m).length;
  const widow = isWidow(m);
  const relTxt = widow ? ((m.gender==='f'?'أرملة ':'أرمل ')+'· الله يرحم '+sp.name+(kids? ' · '+an(kids)+' عيال' : '')) : sp ? ('مع '+sp.name + (kids? ' · '+an(kids)+' عيال' : ' · لسه من غير عيال')) : (m.staySingle ? 'مختار يفضل عزاب' : 'لوحده دلوقتي');
  text(relTxt, W/2, by+452, 18, '#b95d78', 'center', 'normal');
  text(describe(m), W/2, by+482, 18, '#8a7566', 'center', 'normal');
  text('الدخل: '+fmt(rateOf(m))+' / ث', W/2, by+512, 21, '#7a5a1a');
  const isAdultish = ['adult','mid','old'].indexOf(stg.id)>=0;
  const single = !m.spouseId || isWidow(m);
  const c = lvCost(m);
  ctx.fillStyle = st.coins>=c ? '#a9dfc0' : '#ddd5c5'; rr(bx+56, by+532, bw-112, 56, 24); ctx.fill();
  text('ترقية المستوى ('+fmt(c)+')', W/2, by+560, 24, '#2e5a40');
  hit.rows.push({id:'lv', x:bx+56, y:by+532, w:bw-112, h:56});
  const halfW = (bw-112-14)/2;
  ctx.fillStyle = '#cdb8ec'; rr(bx+56, by+600, halfW, 54, 22); ctx.fill();
  text(isAdultish ? (m.job?'غيّر الشغل':'اختار شغل') : 'الشغل للكبار', bx+56+halfW/2, by+627, 20, '#4a3a78');
  if (isAdultish) hit.rows.push({id:'job', x:bx+56, y:by+600, w:halfW, h:54});
  ctx.fillStyle = '#f5dfa8'; rr(bx+56+halfW+14, by+600, halfW, 54, 22); ctx.fill();
  text('زيّن الكارت', bx+56+halfW+14+halfW/2, by+627, 20, '#7a5a1a');
  hit.rows.push({id:'cust', x:bx+56+halfW+14, y:by+600, w:halfW, h:54});
  if (isAdultish && single){
    text(m.staySingle ? 'هيفضل عزاب على طول' : 'لسه أعزب', W/2, by+694, 20, '#8a7566', 'center', 'normal');
  } else if (isAdultish && m.coupleId && babyBlock(m.coupleId)){
    text(babyBlock(m.coupleId), W/2, by+694, 20, '#8a7566', 'center', 'normal');
  } else if (isAdultish && m.coupleId){
    const cost = babyCost(m.coupleId);
    const ok = st.coins>=cost;
    ctx.fillStyle = ok ? '#f7d6a8' : '#ddd5c5'; rr(bx+56, by+666, bw-112, 56, 24); ctx.fill();
    text('خلفوا بيبي ('+fmt(cost)+')', W/2, by+696, 24, '#7a4a1a');
    hit.rows.push({id:'baby', x:bx+56, y:by+666, w:bw-112, h:56});
  } else if (!isAdultish){
    text('هيكبر لوحده مع الوقت ♥', W/2, by+694, 20, '#8a7566', 'center', 'normal');
  } else {
    text('متجوز ♥', W/2, by+694, 20, '#b95d78', 'center', 'normal');
  }
  // choices: marry / stay single / die
  const cy = by+732, cw3 = (bw-112-20)/3, cx0 = bx+56;
  const canMarry = isAdultish && single;
  ctx.fillStyle = canMarry ? '#f5b8c9' : '#e6ddd4'; rr(cx0, cy, cw3, 56, 20); ctx.fill();
  text('يتجوز ♥', cx0+cw3/2, cy+29, 20, canMarry ? '#7a2e44' : '#a89a90');
  if (canMarry) hit.rows.push({id:'marry', x:cx0, y:cy, w:cw3, h:56});
  const sx3 = cx0+cw3+10;
  ctx.fillStyle = m.staySingle ? '#cfe6f5' : '#e8f2fb'; rr(sx3, cy, cw3, 56, 20); ctx.fill();
  text(m.staySingle ? 'هيفضل عزاب ✓' : 'يفضل عزاب', sx3+cw3/2, cy+29, 19, '#2e6a8a');
  hit.rows.push({id:'single', x:sx3, y:cy, w:cw3, h:56});
  const dx3 = sx3+cw3+10;
  ctx.fillStyle = '#f2ddd6'; rr(dx3, cy, cw3, 56, 20); ctx.fill();
  text('يموت', dx3+cw3/2, cy+29, 20, '#8a3a3a');
  hit.rows.push({id:'dieask', x:dx3, y:cy, w:cw3, h:56});
}
function drawConfirmSheet(){
  const cf = ui.confirm; if (!cf){ closeSheet(); return; }
  const m = byId(cf.mid);
  const g = drawPopupFrame('متأكدة؟', 410, '#f6d3d3');
  hit.rows.length = 0;
  const px = g.px, py = g.py, pw = g.pw;
  if (m){ const fk = { gender:m.gender, variant:m.variant||'a', age:m.age, sticker:m.sticker||'none', frame:m.frame||0 };
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(px, py+120, 60, 0, 7); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
    drawPortrait(fk, px, py+120, 54, false);
  }
  wrapText((m?m.name:'')+' هيموت خلاص ومش هيرجع تاني', px, py+222, 22, '#5a4a3a', pw-90, 32);
  ctx.fillStyle='#e9a3a3'; rr(px-pw/2+34, py+268, pw-68, 62, 24); ctx.fill();
  text('أيوه، يموت', px, py+299, 24, '#7a2020');
  hit.rows.push({id:'dieyes', x:px-pw/2+34, y:py+268, w:pw-68, h:62});
  ctx.fillStyle='#a9dfc0'; rr(px-pw/2+34, py+340, pw-68, 62, 24); ctx.fill();
  text('لأ، سيبيه', px, py+371, 24, '#2e5a40');
  hit.rows.push({id:'dieno', x:px-pw/2+34, y:py+340, w:pw-68, h:62});
}

/* ---------- partner sheet ---------- */
function drawPartnerSheet(){
  const m = ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheetFrame('شريك '+m.name, 330, 706);
  hit.rows.length = 0;
  text('اختاري اللي يناسب العيلة', W/2, by+96, 20, '#8a7566', 'center', 'normal');
  (ui.cands||[]).forEach((c,i)=>{
    const ry = by+124 + i*178;
    ctx.fillStyle='#fdf3e3'; rr(bx+18, ry, bw-36, 162, 22); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.25)'; ctx.lineWidth=2.5; ctx.stroke();
    const fake = { gender:c.gender, variant:c.variant||'b', age:c.age, sticker:c.sticker||'none', frame:c.frame||0 };
    drawPortrait(fake, bx+bw-92, ry+58, 52, false);
    text(c.name, bx+bw-170, ry+34, 26, '#4a3b32', 'right');
    text(an(c.age)+' سنة', bx+bw-170, ry+66, 19, '#8a7566', 'right', 'normal');
    text(c.trait, bx+bw-170, ry+96, 18, '#a08a76', 'right', 'normal');
    text('من غير شغل · انتي اللي تختاري', bx+bw-170, ry+126, 17, '#7a5a1a', 'right', 'normal');
    ctx.fillStyle='#f5b8c9'; rr(bx+40, ry+104, 130, 44, 20); ctx.fill();
    text('اختار', bx+105, ry+126, 22, '#7a2e44');
    hit.rows.push({id:'pick'+i, x:bx+40, y:ry+104, w:130, h:44});
  });
}
/* ---------- name sheet ---------- */
function drawNameSheet(){
  const {bx,bw,by} = drawSheetFrame('اسم البيبي', 330, 616);
  hit.rows.length = 0;
  const g = ui.babyGender==='m' ? 'ولد' : 'بنت';
  ctx.fillStyle='#bfe8d8'; rr(W/2-60, by+86, 120, 44, 20); ctx.fill();
  text(g, W/2, by+108, 22, '#2e5a40');
  text('اختاري اسم للبيبي الجديد', W/2, by+166, 22, '#6a5546', 'center', 'normal');
  (ui.nameCands||[]).forEach((n,i)=>{
    const ry = by+206 + i*86;
    ctx.fillStyle='#fdf3e3'; rr(bx+60, ry, bw-120, 72, 22); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.28)'; ctx.lineWidth=2.5; ctx.stroke();
    text(n, W/2, ry+36, 26, '#4a3b32');
    hit.rows.push({id:'name'+i, x:bx+60, y:ry, w:bw-120, h:72});
  });
  ctx.fillStyle='#e8e0d2'; rr(bx+60, by+474, bw-120, 60, 22); ctx.fill();
  text('أسماء تانية', W/2, by+504, 21, '#6a5546');
  hit.rows.push({id:'more', x:bx+60, y:by+474, w:bw-120, h:60});
  text('البيبي بيكبر لوحده مع الوقت', W/2, by+570, 19, '#a08a76', 'center', 'normal');
}
/* ---------- job sheet ---------- */
function drawJobSheet(){
  const m = ui.jobFor || ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheetFrame('شغل '+m.name, 240, 920);
  hit.rows.length = 0;
  const keys = Object.keys(JOBS), per = 6, pages = Math.ceil(keys.length/per);
  ui.jobPage = clamp(ui.jobPage||0, 0, pages-1);
  text('كل شغل بيدي دخل وسعادة بشكل مختلف', W/2, by+96, 18, '#8a7566', 'center', 'normal');
  keys.slice(ui.jobPage*per, ui.jobPage*per+per).forEach((k,i)=>{
    const j = JOBS[k], ry = by+120 + i*102;
    const cur = m.job===k;
    ctx.fillStyle = cur ? '#dff0e4' : '#fdf3e3'; rr(bx+18, ry, bw-36, 92, 20); ctx.fill();
    ctx.strokeStyle = cur ? '#7ab648' : 'rgba(120,90,70,.25)'; ctx.lineWidth = cur?4:2.5; ctx.stroke();
    text(j.name, bx+bw-40, ry+28, 25, '#4a3b32', 'right');
    fitText(j.desc, bx+bw-40, ry+58, 16, '#8a7566', 'right', bw-230);
    const fitF = m.field && FIELDS[m.field] && FIELDS[m.field].jobs.includes(k);
    text('دخل ×'+dec(j.mult)+' · سعادة '+(j.happy>0?'+':(j.happy<0?'−':''))+arDigits(Math.abs(j.happy))+(fitF?' · مناسب لمجالك':''), bx+bw-40, ry+80, 15, fitF?'#2e6a4a':'#7a5a1a', 'right', 'normal');
    if (!cur){
      ctx.fillStyle='#cdb8ec'; rr(bx+36, ry+24, 110, 44, 20); ctx.fill();
      text(m.job?'غيّر':'اختار', bx+91, ry+46, 20, '#4a3a78');
      hit.rows.push({id:'job_'+k, x:bx+36, y:ry+24, w:110, h:44});
    } else {
      ctx.fillStyle='#a9dfc0'; rr(bx+36, ry+24, 110, 44, 20); ctx.fill();
      text('شغال', bx+91, ry+46, 20, '#2e5a40');
    }
  });
  const py = by+120+per*102+4;
  ctx.fillStyle='#e8e0d2'; rr(bx+30, py, 130, 46, 20); ctx.fill();
  text('السابق', bx+95, py+23, 18, '#6a5546'); hit.rows.push({id:'jobprev', x:bx+30, y:py, w:130, h:46});
  ctx.fillStyle='#e8e0d2'; rr(bx+bw-160, py, 130, 46, 20); ctx.fill();
  text('التالي', bx+bw-95, py+23, 18, '#6a5546'); hit.rows.push({id:'jobnext', x:bx+bw-160, y:py, w:130, h:46});
  text(an(ui.jobPage+1)+' / '+an(pages), W/2, py+23, 18, '#8a7566', 'center', 'normal');
}
/* ---------- shop ---------- */
function drawShopSheet(){
  const {bx,bw,by} = drawSheetFrame('المحل', 250, 970);
  hit.rows.length = 0;
  const hn = houseNext();
  const ry0 = by+88;
  ctx.fillStyle='#fdf3e3'; rr(bx+18, ry0, bw-36, 96, 22); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.25)'; ctx.lineWidth=2.5; ctx.stroke();
  ctx.fillStyle='#f7ecdc'; ctx.strokeStyle='rgba(90,60,45,.5)'; ctx.lineWidth=3;
  rr(bx+bw-118, ry0+22, 74, 52, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#cf8f6d'; ctx.beginPath(); ctx.moveTo(bx+bw-126, ry0+24); ctx.lineTo(bx+bw-81, ry0-2); ctx.lineTo(bx+bw-36, ry0+24); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (hn){
    text('وسّع البيت: '+hn.name, bx+bw-140, ry0+30, 24, '#4a3b32', 'right');
    text('ثروتك بتزيد مع كل توسيع', bx+bw-140, ry0+62, 18, '#8a7566', 'right', 'normal');
    ctx.fillStyle = st.coins>=hn.price ? '#f5c85e' : '#ddd5c5'; rr(bx+40, ry0+30, 150, 44, 20); ctx.fill();
    coinIcon(bx+60, ry0+52, 12); text(fmt(hn.price), bx+78, ry0+52, 19, '#7a5a1a', 'left');
    hit.rows.push({id:'house', x:bx+40, y:ry0+30, w:150, h:44});
  } else { text('أكبر بيت في اللعبة', bx+bw-140, ry0+40, 24, '#4a3b32', 'right'); text('مبروك!', bx+bw-140, ry0+70, 18, '#8a7566', 'right', 'normal'); }
  text('ديكور الحوش', bx+bw-40, by+212, 21, '#6a5546', 'right');
  DECOR.forEach((d,i)=>{
    const ry = by+228 + i*84;
    const owned = !!st.owned[d.id];
    ctx.fillStyle = owned ? '#e8e0d2' : '#fdf3e3'; rr(bx+18, ry, bw-36, 74, 18); ctx.fill();
    text(d.name, bx+bw-40, ry+26, 22, '#4a3b32', 'right');
    text(owned?'في الحوش':(d.desc||'بيزيّن البيت'), bx+bw-40, ry+52, 17, '#8a7566', 'right', 'normal');
    ctx.fillStyle = owned ? '#c8bfae' : (st.coins>=d.price?'#f5c85e':'#ddd5c5');
    rr(bx+40, ry+18, 140, 40, 18); ctx.fill();
    if (owned) text('عندك', bx+110, ry+38, 19, '#7a5a1a');
    else { coinIcon(bx+58, ry+38, 11); text(fmt(d.price), bx+74, ry+38, 19, '#7a5a1a', 'left'); }
    if (!owned) hit.rows.push({id:'decor_'+d.id, x:bx+40, y:ry+18, w:140, h:40});
  });
  text('شخصيات تنضم للعيلة', bx+bw-40, by+668, 21, '#6a5546', 'right');
  CHAR_SHOP.forEach((c,i)=>{
    const ry = by+684 + i*84;
    const bal = c.cur==='gems' ? st.gems : st.crowns;
    ctx.fillStyle='#fdf3e3'; rr(bx+18, ry, bw-36, 74, 18); ctx.fill();
    const fake = { gender:c.gender, variant:'b', age:26, sticker:'none', frame:0 };
    drawPortrait(fake, bx+bw-62, ry+37, 28, false);
    text(c.name, bx+bw-110, ry+24, 21, '#4a3b32', 'right');
    text(c.desc, bx+bw-110, ry+50, 16, '#8a7566', 'right', 'normal');
    ctx.fillStyle = bal>=c.price ? '#f5c85e' : '#ddd5c5'; rr(bx+40, ry+18, 140, 40, 18); ctx.fill();
    if (c.cur==='gems') gemIcon(bx+58, ry+38, 11); else crownIcon(bx+58, ry+38, 11);
    text(an(c.price), bx+74, ry+38, 19, '#7a5a1a', 'left');
    hit.rows.push({id:'char_'+c.id, x:bx+40, y:ry+18, w:140, h:40});
  });
}
/* ---------- story ---------- */
function drawVillageSheet(quiet){
  const {bx,bw,by} = drawSheetFrame('القرية', 240, 800, quiet);
  hit.rows.length = 0;
  text('دوس على الأرض عشان تبني أو تطوّر', bx+bw-40, by+92, 17, '#8a7566', 'right', 'normal');
  const vhNow = villageHappy();
  ctx.fillStyle = 'rgba(191,232,216,.9)'; rr(bx+20, by+76, 156, 32, 16); ctx.fill();
  fitText('سعادة العيلة +'+an(vhNow), bx+98, by+92, 16, '#2e5a40', 'center', 140);
  const fx = bx+12, fy = by+112, fw = bw-24, fh = 664;
  const g = ctx.createLinearGradient(0, fy, 0, fy+fh);
  g.addColorStop(0,'#e9f6d4'); g.addColorStop(1,'#d2e8b0');
  ctx.fillStyle = g; rr(fx,fy,fw,fh,24); ctx.fill();
  ctx.strokeStyle='rgba(110,145,95,.35)'; ctx.lineWidth=3; ctx.stroke();
  ctx.strokeStyle='#e7d4a9'; ctx.lineWidth=20; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(fx+fw/2, fy+14); ctx.lineTo(fx+fw/2, fy+fh-14); ctx.stroke();
  ctx.strokeStyle='rgba(196,172,128,.6)'; ctx.lineWidth=3; ctx.setLineDash([10,16]);
  ctx.beginPath(); ctx.moveTo(fx+fw/2, fy+14); ctx.lineTo(fx+fw/2, fy+fh-14); ctx.stroke(); ctx.setLineDash([]);
  const cw = (fw-52)/2, ch = (fh-46)/4;
  VILLAGE.forEach((v,i)=>{
    const col = i%2, row = Math.floor(i/2);
    const x = fx+14 + col*(cw+24), y = fy+12 + row*(ch+7);
    const lv = villageLv(v.id), cost = villageCost(v);
    ctx.fillStyle = lv ? '#fbf6e8' : '#f2e9d1';
    rr(x, y, cw, ch, 16); ctx.fill();
    if (!lv){
      ctx.setLineDash([10,8]); ctx.strokeStyle='rgba(150,120,85,.55)'; ctx.lineWidth=3; ctx.stroke(); ctx.setLineDash([]);
      const sx2 = x+58, sy2 = y+ch-58;
      ctx.fillStyle='#b98a5e'; rr(sx2-4, sy2, 8, 44, 3); ctx.fill();
      ctx.fillStyle='#f5dfa8'; rr(sx2-40, sy2-30, 80, 34, 8); ctx.fill();
      ctx.strokeStyle='rgba(120,90,70,.45)'; ctx.lineWidth=2.4; ctx.stroke();
      text('للبيع', sx2, sy2-13, 18, '#7a5a1a');
      text(v.name, x+cw-16, y+34, 20, '#8a7566', 'right');
      coinIcon(x+cw-96, y+ch-34, 10); text(fmt(cost), x+cw-80, y+ch-34, 19, '#7a5a1a', 'left');
    } else {
      ctx.strokeStyle='rgba(120,90,70,.32)'; ctx.lineWidth=2.5; ctx.stroke();
      drawVillageHouse(x+74, y+ch-48, 0.92, v, lv);
      text(v.name, x+cw-16, y+34, 20, '#4a3b32', 'right');
      text(an(v.rate*lv)+' / ث', x+cw-16, y+62, 17, '#2e6a4a', 'right', 'normal');
      if (lv<3) text('طوّر · '+fmt(cost), x+cw-16, y+ch-34, 18, '#7a5a1a', 'right');
      else text('آخر مستوى', x+cw-16, y+ch-34, 17, '#7a6a5a', 'right');
    }
    hit.rows.push({id:'plot_'+v.id, x:x+6, y:y+6, w:cw-12, h:ch-12});
  });
}
function drawPlotSheet(){
  const v = VILLAGE.find(z=>z.id===ui.plotId); if (!v) return;
  const lv = villageLv(v.id), cost = villageCost(v), maxed = lv>=3;
  const {bx,bw,by} = drawSheetFrame(v.name, 240, 760);
  hit.rows.length = 0;
  ctx.fillStyle = '#e9f6d4'; rr(bx+26, by+66, bw-52, 190, 24); ctx.fill();
  ctx.strokeStyle='rgba(110,145,95,.3)'; ctx.lineWidth=3; ctx.stroke();
  drawVillageHouse(W/2, by+206, 1.9, v, lv);
  text(lv ? 'المستوى '+an(lv)+' من ٣' : 'أرض فاضية', W/2, by+282, 22, '#4a3b32');
  text(v.desc, W/2, by+312, 18, '#8a7566', 'center', 'normal');
  const sf = staffOf(v.id);
  const bonus = staffBonus(v.id);
  text('دخل: '+an(Math.round(v.rate*lv*bonus))+' / ث'+(bonus>1?'  ×'+dec(bonus):''), W/2, by+344, 21, '#2e6a4a');
  if (!maxed) text('بعد التطوير: '+an(Math.round(v.rate*(lv+1)*bonus))+' / ث', W/2, by+372, 17, '#7a6a5a', 'center', 'normal');

  const hy = by+392;
  ctx.fillStyle='#fdf3e3'; rr(bx+24, hy, bw-48, 66, 20); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.22)'; ctx.lineWidth=2; ctx.stroke();
  text('العمال', bx+bw-44, hy+22, 20, '#4a3b32', 'right');
  text(an(sf.w)+' من '+an(v.need||0), bx+bw-44, hy+48, 17, '#8a7566', 'right', 'normal');
  if (lv && sf.w < (v.need||0)){
    const hc = hireCost(v.id);
    ctx.fillStyle = st.coins>=hc ? '#f5c85e' : '#e8e0d2';
    rr(bx+40, hy+13, 170, 42, 18); ctx.fill();
    coinIcon(bx+62, hy+34, 11); fitText(fmt(hc), bx+78, hy+34, 19, '#7a5a1a', 'left', 96);
    hit.rows.push({id:'hirew', x:bx+40, y:hy+13, w:170, h:42});
  } else if (!lv){
    text('ابني الأول', bx+125, hy+34, 17, '#a08a76');
  } else {
    text('مليان', bx+125, hy+34, 18, '#7a6a5a');
  }

  const my = by+468;
  ctx.fillStyle='#fdf3e3'; rr(bx+24, my, bw-48, 66, 20); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.22)'; ctx.lineWidth=2; ctx.stroke();
  const mgr = sf.mgr ? byId(sf.mgr) : null;
  text('المدير', bx+bw-44, my+22, 20, '#4a3b32', 'right');
  if (mgr){
    const fake = { gender:mgr.gender, variant:mgr.variant||'a', age:mgr.age, sticker:mgr.sticker||'none', frame:mgr.frame||0 };
    drawPortrait(fake, bx+bw-56, my+46, 20, false);
    text(mgr.name+' · '+JOBS[mgr.job].name, bx+bw-84, my+46, 18, managerFits(v.id, mgr) ? '#2e6a4a' : '#8a7566', 'right', 'normal');
  } else {
    fitText('من غير مدير · محتاجة '+jobsText(v), bx+bw-44, my+46, 16, '#a08a76', 'right', bw-250);
  }
  ctx.fillStyle = '#cdb8ec'; rr(bx+40, my+13, 120, 42, 18); ctx.fill();
  text('غيّر', bx+100, my+34, 19, '#4a3a78');
  hit.rows.push({id:'setmgr', x:bx+40, y:my+13, w:120, h:42});

  const label = maxed ? 'آخر مستوى' : (lv ? 'طوّر بـ '+fmt(cost) : 'ابني بـ '+fmt(cost));
  ctx.fillStyle = maxed ? '#ddd5c5' : (st.coins>=cost ? '#f5c85e' : '#e8e0d2');
  rr(bx+56, by+556, bw-112, 62, 24); ctx.fill();
  text(label, W/2, by+587, 23, maxed ? '#7a6a5a' : '#7a5a1a');
  if (!maxed) hit.rows.push({id:'plotbuy', x:bx+56, y:by+556, w:bw-112, h:62});
  ctx.fillStyle='#bfe8d8'; rr(bx+56, by+630, bw-112, 56, 22); ctx.fill();
  text('رجوع للقرية', W/2, by+658, 21, '#3f6a58');
  hit.rows.push({id:'plotback', x:bx+56, y:by+630, w:bw-112, h:56});
}

function drawStaffPick(){
  const v = VILLAGE.find(z=>z.id===ui.plotId); if (!v) return;
  const {bx,bw,by} = drawSheetFrame('مدير '+v.name, 240, 700);
  hit.rows.length = 0;
  fitText('الشغل المناسب: '+jobsText(v), W/2, by+92, 17, '#8a7566', 'center', bw-60);
  const list = eligibleManagers(v.id).sort((x,y)=>managerFits(v.id,y)-managerFits(v.id,x)).slice(0,5);
  if (!list.length) text('مفيش حد كبير في العيلة لسه', W/2, by+160, 19, '#a08a76');
  list.forEach((m,i)=>{
    const ry = by+124 + i*82;
    const fits = managerFits(v.id, m);
    ctx.fillStyle = fits ? '#e9f6d4' : '#fdf3e3'; rr(bx+40, ry, bw-80, 70, 20); ctx.fill();
    ctx.strokeStyle = fits ? 'rgba(80,140,105,.5)' : 'rgba(120,90,70,.2)'; ctx.lineWidth = fits?3:2; ctx.stroke();
    const fake = { gender:m.gender, variant:m.variant||'a', age:m.age, sticker:m.sticker||'none', frame:m.frame||0 };
    drawPortrait(fake, bx+86, ry+35, 24, false);
    text(m.name, bx+bw-70, ry+26, 21, '#4a3b32', 'right');
    text(JOBS[m.job].name+(fits?' · مناسب':' · مش مناسب'), bx+bw-70, ry+50, 16, fits?'#2e6a4a':'#8a7566', 'right', 'normal');
    hit.rows.push({id:'mgr_'+m.id, x:bx+40, y:ry, w:bw-80, h:70});
  });
  const cy = by+124 + Math.max(1,list.length)*82 + 10;
  ctx.fillStyle='#e8e0d2'; rr(bx+40, cy, bw-80, 56, 20); ctx.fill();
  text('من غير مدير', W/2, cy+28, 19, '#6a5546');
  hit.rows.push({id:'mgr_none', x:bx+40, y:cy, w:bw-80, h:56});
  ctx.fillStyle='#bfe8d8'; rr(bx+40, cy+70, bw-80, 56, 20); ctx.fill();
  text('رجوع', W/2, cy+98, 19, '#3f6a58');
  hit.rows.push({id:'plotback', x:bx+40, y:cy+70, w:bw-80, h:56});
}
function drawStorySheet(){
  const s = STORY.find(x=>x.id===ui.storyId);
  if (storyImg) ctx.drawImage(storyImg, 0, 0, W, H); else { ctx.fillStyle='#f3e6d8'; ctx.fillRect(0,0,W,H); }
  ctx.fillStyle='rgba(40,30,25,.35)'; ctx.fillRect(0,0,W,H);
  if (!s) return;
  ctx.fillStyle='rgba(255,248,238,.95)'; rr(40,70,W-80,74,28); ctx.fill();
  text('فصل: '+s.title, W/2, 107, 30, '#3f6a58');
  const line = s.lines[Math.min(ui.storyLine, s.lines.length-1)];
  const speaker = line[0], msg = line[1];
  ctx.fillStyle='rgba(255,248,238,.97)'; rr(48, 190, W-96, 200, 28); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=3; ctx.stroke();
  text(speaker, W/2, 226, 24, '#b95d78');
  const fs2 = clamp(Math.round(25 - Math.max(0, msg.length-30)*0.25), 15, 25);
  text(msg, W/2, 300, fs2, '#4a3b32');
  const members = st.members.slice(0,2);
  members.forEach((m,i)=>{
    const px = i===0 ? 170 : W-170;
    ctx.fillStyle='rgba(255,248,238,.9)'; ctx.beginPath(); ctx.arc(px, 980, 92, 0, 7); ctx.fill();
    drawPortrait(m, px, 980, 84, false);
    text(m.name, px, 1086, 22, '#fff8ee');
  });
  const prog = (ui.storyLine+1)/s.lines.length;
  ctx.fillStyle='rgba(255,248,238,.45)'; rr(140, 1150, W-280, 18, 9); ctx.fill();
  ctx.fillStyle='#f5c85e'; rr(140, 1150, (W-280)*prog, 18, 9); ctx.fill();
  text('اضغطي لتكملي القصة', W/2, 1200, 20, '#fff8ee', 'center', 'normal');
  hit.close = null;
}
/* ---------- settings ---------- */
function drawSetSheet(){
  const {bx,bw,by} = drawSheetFrame('الإعدادات', 300, 820);
  hit.rows.length = 0;
  text('عيلة القمر', W/2, by+96, 30, '#4a3b32');
  const stats = [
    ['عدد أفراد العيلة', an(st.members.length)],
    ['إجمالي الثروة', fmt(wealth())],
    ['لفلك', 'لفل '+an(playerLv())+' · '+playerTitle()],
    ['عدد الأجيال', an(maxGen()+1)],
    ['فصول القصة', an(st.story.done.length)+' / '+an(STORY.length)],
  ];
  stats.forEach((s2,i)=>{
    const ry = by+130 + i*44;
    text(s2[0], bx+bw-60, ry, 20, '#8a7566', 'right', 'normal');
    text(s2[1], bx+60, ry, 21, '#4a3b32', 'left');
  });
  text('الموسيقى', bx+bw-60, by+382, 21, '#6a5546', 'right');
  ctx.fillStyle='#e8dfcd'; rr(bx+60, by+370, bw-240, 24, 12); ctx.fill();
  ctx.fillStyle='#8ed7f5'; rr(bx+60, by+370, (bw-240)*st.snd.mus, 24, 12); ctx.fill();
  hit.rows.push({id:'mus', x:bx+60, y:by+358, w:bw-240, h:48});
  text('المؤثرات', bx+bw-60, by+452, 21, '#6a5546', 'right');
  ctx.fillStyle='#e8dfcd'; rr(bx+60, by+440, bw-240, 24, 12); ctx.fill();
  ctx.fillStyle='#f5b8c9'; rr(bx+60, by+440, (bw-240)*st.snd.sfx, 24, 12); ctx.fill();
  hit.rows.push({id:'sfx', x:bx+60, y:by+428, w:bw-240, h:48});
  ctx.fillStyle = st.snd.on?'#a9dfc0':'#ddd5c5'; rr(bx+56, by+510, bw-112, 62, 24); ctx.fill();
  text(st.snd.on?'الصوت شغال':'الصوت مقفول', W/2, by+541, 24, '#2e5a40');
  hit.rows.push({id:'mute', x:bx+56, y:by+510, w:bw-112, h:62});
  const nd = st.members.filter(m=>m.dead).length;
  ctx.fillStyle='#d9d3e6'; rr(bx+56, by+590, bw-112, 56, 22); ctx.fill();
  text('الإرث العائلي ('+an(nd)+')', W/2, by+618, 21, '#4a3a78');
  hit.rows.push({id:'departed', x:bx+56, y:by+590, w:bw-112, h:56});
  ctx.fillStyle='#f6d3d3'; rr(bx+56, by+660, bw-112, 56, 22); ctx.fill();
  text('ابدأ عيلة جديدة من الصفر', W/2, by+688, 21, '#9a3a3a');
  hit.rows.push({id:'resetask', x:bx+56, y:by+660, w:bw-112, h:56});
  text('اللعبة بتتحفظ لوحدها', W/2, by+748, 19, '#a08a76', 'center', 'normal');
  text('v'+GAME_VER, W/2, by+782, 17, '#c0b0a0', 'center', 'normal');
}
/* ---------- custom ---------- */
function drawResetSheet(){
  const {bx,bw,by} = drawSheetFrame('نبدأ من الصفر؟', 400, 520);
  hit.rows.length = 0;
  text('ده هيمسح كل حاجة:', W/2, by+120, 24, '#4a3b32');
  text('العيلة والقرية والكوينز والتيجان والألماس', W/2, by+168, 20, '#8a7566', 'center', 'normal');
  text('ومينفعش ترجعهم تاني أبداً', W/2, by+214, 22, '#b04a4a');
  ctx.fillStyle='#e9a3a3'; rr(bx+56, by+270, bw-112, 62, 24); ctx.fill();
  text('امسح وابدأ من جديد', W/2, by+301, 24, '#7a2020');
  hit.rows.push({id:'resetgo', x:bx+56, y:by+270, w:bw-112, h:62});
  ctx.fillStyle='#a9dfc0'; rr(bx+56, by+352, bw-112, 62, 24); ctx.fill();
  text('لأ، ارجع', W/2, by+383, 24, '#2e5a40');
  hit.rows.push({id:'resetno', x:bx+56, y:by+352, w:bw-112, h:62});
}
function drawDecideSheet(){
  const d = ui.decId; const info = d && decisionInfo(d);
  if (!info){ closeSheet(); return; }
  const n = info.opts.length;
  const h = 376 + n*104 + 78;
  const g = drawPopupFrame(info.title, h, '#f7c9d8');
  hit.rows.length = 0;
  const px = g.px, py = g.py, pw = g.pw;
  const m = info.m;
  const fk = { gender:m.gender, variant:m.variant||'a', age:m.age, sticker:m.sticker||'none', frame:m.frame||0 };
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(px, py+120, 62, 0, 7); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
  drawPortrait(fk, px, py+120, 56, (m._blinkUntil||0)>NOW);
  text(m.name, px, py+202, 32, '#4a3b32');
  text(an(m.age)+' سنة · '+incomeLine(m), px, py+236, 18, '#8a7566', 'center', 'normal');
  ctx.fillStyle='#f6efe2'; rr(px-pw/2+26, py+260, pw-52, 92, 22); ctx.fill();
  wrapText(info.line, px, py+306, 21, '#6a5546', pw-110, 31);
  info.opts.forEach((o,i)=>{
    const ry = py+372 + i*104;
    const costShown = decCost(d, o);
    const ok = st.coins >= costShown;
    const bwi = pw-52;
    ctx.fillStyle = ok ? (o.cost ? '#fdf3e3' : '#e8f5e6') : '#eee7da';
    rr(px-bwi/2, ry, bwi, 88, 24); ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(120,90,70,.3)' : 'rgba(120,90,70,.16)'; ctx.lineWidth=3; ctx.stroke();
    text(o.name, px+bwi/2-26, ry+30, 25, ok?'#4a3b32':'#9a8f84', 'right');
    fitText(o.sub, px+bwi/2-26, ry+64, 16, '#8a7566', 'right', bwi-190);
    ctx.fillStyle = ok ? '#f5c85e' : '#d8d0c0'; rr(px-bwi/2+22, ry+22, 142, 44, 20); ctx.fill();
    text(costShown ? fmt(costShown) : 'مجاني', px-bwi/2+93, ry+45, 20, '#6a4a10');
    hit.rows.push({id:'dec_'+i, x:px-bwi/2, y:ry, w:bwi, h:88});
  });
  const left = (st.pending||[]).length-1;
  if (left>0) text('في '+an(left)+' قرار تاني مستني', px, py+h-74, 16, '#a08a76', 'center', 'normal');
  ctx.fillStyle='#efe6d8'; rr(px-95, py+h-56, 190, 44, 20); ctx.fill();
  text('بعدين', px, py+h-34, 19, '#6a5546');
  hit.rows.push({id:'decskip', x:px-95, y:py+h-56, w:190, h:44});
}
function drawResultSheet(){
  const r = ui.result; if (!r){ closeSheet(); return; }
  const m = byId(r.mid) || ui.sel;
  const h = 470;
  const g = drawPopupFrame(r.title, h, '#bfe8d8');
  hit.rows.length = 0;
  const px = g.px, py = g.py, pw = g.pw;
  if (m){ const fk = { gender:m.gender, variant:m.variant||'a', age:m.age, sticker:m.sticker||'none', frame:m.frame||0 };
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(px, py+120, 62, 0, 7); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.35)'; ctx.lineWidth=3; ctx.stroke();
    drawPortrait(fk, px, py+120, 56, false);
    text(m.name, px, py+202, 28, '#4a3b32');
  }
  ctx.fillStyle='#f6efe2'; rr(px-pw/2+26, py+232, pw-52, 90, 22); ctx.fill();
  wrapText(r.line, px, py+277, 22, '#5a4a3a', pw-110, 31);
  if (r.sub) text(r.sub, px, py+352, 19, '#7a5a1a');
  ctx.fillStyle='#f5a24a'; rr(px-190, py+h-88, 380, 66, 26); ctx.fill();
  text(r.next==='baby' ? 'سمّي البيبي' : 'تمام', px, py+h-55, 27, '#fff8ee');
  hit.rows.push({id:'res_ok', x:px-190, y:py+h-88, w:380, h:66});
}

function trIcon(t, x, y, r, on){
  ctx.save();
  ctx.globalAlpha = on ? 1 : .38;
  ctx.fillStyle = on ? t.c1 : '#d8d2c8';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = on ? t.c2 : '#b8b2a8'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = on ? t.c2 : '#b8b2a8';
  if (t.id==='gold'){ rr(x-r*0.55, y-r*0.18, r*1.1, r*0.62, r*0.14); ctx.fill(); ctx.fillStyle='#fff8ee'; rr(x-r*0.1, y-r*0.1, r*0.2, r*0.3, 3); ctx.fill(); }
  else if (t.id==='pen'){ ctx.save(); ctx.translate(x,y); ctx.rotate(-0.6); ctx.fillRect(-r*0.12, -r*0.62, r*0.24, r*1.05); ctx.beginPath(); ctx.moveTo(-r*0.12, r*0.43); ctx.lineTo(r*0.12, r*0.43); ctx.lineTo(0, r*0.7); ctx.closePath(); ctx.fill(); ctx.restore(); }
  else if (t.id==='carpet'){ ctx.fillStyle = on ? t.c1 : '#d8d2c8'; rr(x-r*0.6, y-r*0.3, r*1.2, r*0.6, r*0.2); ctx.fill(); ctx.strokeStyle = on ? '#fff8ee' : '#e8e2d8'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(x-r*0.5,y); ctx.lineTo(x+r*0.5,y); ctx.stroke(); }
  else if (t.id==='lamp'){ ctx.beginPath(); ctx.ellipse(x, y+r*0.05, r*0.55, r*0.4, 0, 0, 7); ctx.fill(); ctx.fillRect(x-r*0.1, y-r*0.6, r*0.2, r*0.5); }
  else if (t.id==='ring'){ ctx.strokeStyle = on ? t.c2 : '#b8b2a8'; ctx.lineWidth = r*0.18; ctx.beginPath(); ctx.arc(x, y+r*0.08, r*0.44, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y-r*0.36, r*0.2, 0, 7); ctx.fill(); }
  else if (t.id==='book'){ rr(x-r*0.5, y-r*0.42, r*1.0, r*0.84, r*0.12); ctx.fill(); ctx.strokeStyle='#fff8ee'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(x, y-r*0.4); ctx.lineTo(x, y+r*0.4); ctx.stroke(); }
  ctx.restore();
}
function drawTreasureSheet(){
  const hasLamp0 = hasTr('lamp');
  const sh0 = 116 + TREASURES.length*104 + (hasLamp0?88:26);
  const {bx,bw,by} = drawSheetFrame('كنز العيلة', 1092-sh0, sh0);
  hit.rows.length = 0;
  const owned = st.treasures || [];
  text('كل جيل جديد بيدخل العيلة بيسيب حاجة ليها', W/2, by+92, 18, '#8a7566', 'center', 'normal');
  TREASURES.forEach((t,i)=>{
    const ry = by+112 + i*104;
    const rec = owned.find(x=>x.id===t.id);
    const on = !!rec;
    ctx.fillStyle = on ? '#fdf3e3' : '#f2eee6';
    rr(bx+24, ry, bw-48, 94, 20); ctx.fill();
    ctx.strokeStyle = on ? 'rgba(120,90,70,.26)' : 'rgba(120,90,70,.12)'; ctx.lineWidth=2.5; ctx.stroke();
    trIcon(t, bx+bw-76, ry+47, 30, on);
    text(t.name, bx+bw-124, ry+38, 23, on ? '#4a3b32' : '#9a9086', 'right');
    fitText(t.eff, bx+bw-124, ry+70, 17, on ? '#8a7566' : '#a8a096', 'right', bw-210);
    if (on){
      const gl = GEN_LABEL[Math.min(rec.gen, GEN_LABEL.length-1)];
      ctx.fillStyle='#e8f5e6'; rr(bx+34, ry+26, 152, 42, 18); ctx.fill();
      fitText('من '+gl, bx+110, ry+53, 15, '#2e5a40', 'center', 140);
    } else {
      text('لسه مقفول', bx+46, ry+54, 16, '#a8a096', 'left', 'normal');
    }
  });
  const hasLamp = hasTr('lamp');
  const wishLeft = hasLamp && (st.lampGen||0) !== maxGen();
  const wy = by+112 + TREASURES.length*104 + 6;
  if (hasLamp){
    const ok = wishLeft;
    ctx.fillStyle = ok ? '#f5a24a' : '#e6e0d4';
    rr(bx+90, wy, bw-180, 66, 26); ctx.fill();
    text(ok ? 'اطلب أمنية (مجانية)' : 'استعملت أمنية الجيل ده', W/2, wy+41, 23, ok ? '#fff8ee' : '#a8a096');
    if (ok) hit.rows.push({id:'tr_wish', x:bx+90, y:wy, w:bw-180, h:66});
  }
}
function drawDepartedSheet(){
  const {bx,bw,by} = drawSheetFrame('الإرث العائلي', 240, 760);
  hit.rows.length = 0;
  const dead = st.members.filter(m=>m.dead).sort((a,b)=>(b.diedDay||0)-(a.diedDay||0));
  if (!dead.length) text('الحمد لله، لسه مفيش حد راح', W/2, by+200, 21, '#8a7566', 'center', 'normal');
  dead.slice(0,8).forEach((m,i)=>{
    const ry = by+92 + i*76;
    ctx.fillStyle='#efeaf4'; rr(bx+24, ry, bw-48, 66, 18); ctx.fill();
    const sp = m.spouseId ? byId(m.spouseId) : null;
    const fk = { gender:m.gender, variant:m.variant||'a', age:m.age, sticker:m.sticker||'none', frame:m.frame||0 };
    ctx.save(); ctx.globalAlpha = .75; drawPortrait(fk, bx+bw-64, ry+33, 25, false); ctx.restore();
    text(m.name, bx+bw-104, ry+24, 22, '#4a3b32', 'right');
    fitText('عاش '+an(m.age)+' سنة'+(sp ? ' · متجوز '+sp.name : ''), bx+bw-104, ry+50, 16, '#8a8090', 'right', bw-160);
  });
  if (dead.length>8) text('و '+an(dead.length-8)+' كمان', W/2, by+92+8*76+14, 17, '#8a8090', 'center', 'normal');
}
function drawCustomSheet(){
  const m = ui.sel; if (!m) return;
  const {bx,bw,by} = drawSheetFrame('زيّن كارت '+m.name, 330, 706);
  hit.rows.length = 0;
  ctx.fillStyle = frameColor(m); rr(W/2-80, by+86, 160, 160, 24); ctx.fill();
  drawPortrait(m, W/2, by+166, 64, (m._blinkUntil||0)>NOW);
  text('لون الإطار', bx+bw-60, by+276, 22, '#6a5546', 'right');
  FRAMES.forEach((c,i)=>{
    const fx = bx+56+(i%3)*170, fy = by+296+Math.floor(i/3)*84;
    ctx.fillStyle=c; rr(fx,fy,150,64,18); ctx.fill();
    ctx.strokeStyle = m.frame===i?'#4a3b32':'rgba(120,90,70,.25)'; ctx.lineWidth = m.frame===i?5:2.5; ctx.stroke();
    text(FRAME_NAMES[i], fx+75, fy+32, 20, '#4a3b32');
    hit.rows.push({id:'frame'+i, x:fx, y:fy, w:150, h:64});
  });
  text('ملصق', bx+bw-60, by+492, 22, '#6a5546', 'right');
  STICKERS.forEach((s2,i)=>{
    const fx = bx+40+i*146;
    ctx.fillStyle = m.sticker===s2?'#cdb8ec':'#f0e8d8'; rr(fx,by+512,136,60,18); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=2.5; ctx.stroke();
    text(STICKER_NAMES[s2], fx+68, by+542, 20, '#4a3b32');
    hit.rows.push({id:'st'+i, x:fx, y:by+512, w:136, h:60});
  });
  ctx.fillStyle='#a9dfc0'; rr(bx+56, by+610, bw-112, 62, 24); ctx.fill();
  text('تمام', W/2, by+641, 24, '#2e5a40');
  hit.rows.push({id:'done', x:bx+56, y:by+610, w:bw-112, h:62});
}

/* ---------- input ---------- */
function toCanvas(e){
  const r = cv.getBoundingClientRect();
  return { x:(e.clientX-r.left)*(cv.width/r.width), y:(e.clientY-r.top)*(cv.height/r.height) };
}
const ptrs = new Map();
let dragging = false, pinchD = 0, pinchM = {x:0,y:0};
function tapSlop(){
  const r = cv.getBoundingClientRect();
  const f = cv.width / Math.max(1, r.width);
  return Math.max(14, 11 * f);
}
function pinchState(){
  const a = Array.from(ptrs.values());
  if (a.length < 2) return null;
  return { d: Math.max(20, Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y)), mx:(a[0].x+a[1].x)/2, my:(a[0].y+a[1].y)/2 };
}
cv.addEventListener('pointerdown', e=>{
  const p = toCanvas(e);
  ptrs.set(e.pointerId, Object.assign({sx:p.x, sy:p.y}, p));
  dragging = false;
  pinchD = 0; pinchM = {x:0,y:0};
  const ps = pinchState(); if (ps){ pinchD = ps.d; pinchM = {x:ps.mx, y:ps.my}; }
  sndInit();
  if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch(err){} }
});
cv.addEventListener('pointermove', e=>{
  const prev = ptrs.get(e.pointerId); if (!prev) return;
  const p = toCanvas(e); ptrs.set(e.pointerId, Object.assign({sx:prev.sx, sy:prev.sy}, p));
  if (ptrs.size >= 2){
    const ps = pinchState(); if (!ps) return;
    if (pinchD > 0){
      const f = ps.d/pinchD;
      if (Math.abs(f-1) > 0.004) zoomAt(f, ps.mx, ps.my);
      cam.dx += ps.mx - pinchM.x; cam.dy += ps.my - pinchM.y;
      layout();
      dragging = true;
    }
    pinchD = ps.d; pinchM = {x:ps.mx, y:ps.my};
    return;
  }
  if (Math.hypot(p.x-prev.sx, p.y-prev.sy) > tapSlop()) dragging = true;
  if (dragging){ cam.dx += p.x-prev.x; cam.dy += p.y-prev.y; }
});
function endPointer(e){
  const prev = ptrs.get(e.pointerId);
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2){ pinchD = 0; }
  if (!dragging && prev && ptrs.size === 0) handleTap(prev.x, prev.y);
  if (ptrs.size === 0) dragging = false;
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
function near(x,y,o,pad){ return o && Math.hypot(x-o.x, y-o.y) <= (o.r||30) + (pad||0); }
function handleTap(x,y){
  if (st.over){
    if (hit.over && inRect(x,y,hit.over.x,hit.over.y,hit.over.w,hit.over.h)){ freshRun(); }
    return;
  }
  if (ui.sheet==='story'){ advanceStory(); return; }
  if (ui.sheet){
    if (hit.close && near(x,y,hit.close)){ closeSheet(); return; }
    for (const row of hit.rows){
      if (inRect(x,y,row.x,row.y,row.w,row.h)){ doRow(row.id, x, y); return; }
    }
    if (y < 300 || y > 1215) closeSheet();
    return;
  }
  if (hit.home && near(x,y,hit.home,6)){ openSheet('home'); return; }
  if (hit.staffBtn && near(x,y,hit.staffBtn,6)){ openSheet('staff'); return; }
  if (hit.gift && near(x,y,hit.gift,6)){ claimDaily(); return; }
  if (hit.treasure && near(x,y,hit.treasure,6)){ openSheet('treasure'); return; }
  if (hit.legacy && near(x,y,hit.legacy,6)){ openSheet('departed'); return; }
  if (hit.dec && near(x,y,hit.dec,6)){ openDecisions(); return; }
  for (const t of hit.tabs){
    if (inRect(x,y,t.x-t.w/2,t.y-38,t.w,84)){
      ui.tab = t.id;
      if (t.id==='shop') openSheet('shop');
      else if (t.id==='village') openSheet('village');
      else if (t.id==='story') startStory();
      else if (t.id==='set') openSheet('set');
      else sfx('tap');
      return;
    }
  }
  const vx = (x - view.ox)/view.s, vy = (y - view.oy)/view.s;
  for (const c of hit.cards){
    if (inRect(vx,vy,c.x-c.w/2,c.y-c.h/2,c.w,c.h)){ ui.sel = byId(c.id); openSheet('member'); return; }
  }
}
function doRow(id, x, y){
  if (id==='home_wish'){ openSheet('wish'); return; }
  if (id==='home_staff'){ openSheet('staff'); return; }
  if (id==='home_host'){ hostGuest(); return; }
  if (id==='home_decline'){ declineGuest(); return; }
  if (id.indexOf('hire_')===0){ hireServant(id.slice(5)); return; }
  if (id.indexOf('fire_')===0){ fireServant(id.slice(5)); return; }
  if (id.indexOf('wish_')===0){ makeWish(id.slice(5)); return; }
  if (ui.sel && ui.sel.dead && ['lv','job','marry','baby','tr_skill','tr_love','cust'].includes(id)) return;
  const m = ui.sel;
  if (id==='lv' && m){ levelUp(m); return; }
  if (id==='tr_skill' && m){ train(m, 'skill'); return; }
  if (id==='tr_love' && m){ train(m, 'love'); return; }
  if (id.indexOf('plot_')===0){ ui.plotId = id.slice(5); openSheet('plot'); return; }
  if (id==='plotbuy'){ const pv = VILLAGE.find(z=>z.id===ui.plotId); if (pv) buyVillage(pv); return; }
  if (id==='jobprev'){ ui.jobPage=(ui.jobPage||0)-1; sfx('tap'); return; }
  if (id==='jobnext'){ ui.jobPage=(ui.jobPage||0)+1; sfx('tap'); return; }
  if (id==='departed'){ openSheet('departed'); return; }
  if (id==='resetask'){ openSheet('reset'); return; }
  if (id==='resetno'){ openSheet('set'); return; }
  if (id==='resetgo'){ freshRun(); return; }
  if (id==='hirew'){ hireWorker(ui.plotId); return; }
  if (id==='setmgr'){ openSheet('staffpick'); return; }
  if (id.indexOf('mgr_')===0){ setManager(ui.plotId, id==='mgr_none' ? null : +id.slice(4)); openSheet('plot'); return; }
  if (id==='plotback'){ openSheet('village'); return; }
  if (id.indexOf('vil_')===0){ const v = VILLAGE.find(x=>x.id===id.slice(4)); if (v) buyVillage(v); return; }
  if (id==='job' && m){
    if (!m.sector && !m.job && !m.field){ addPending('career', m); ui.decId = (st.pending||[]).find(d=>d.k==='career'&&d.mid===m.id); if (ui.decId){ openSheet('decide'); return; } }
    ui.jobFor = m; openSheet('job'); return; }
  if (id==='tr_wish'){
    if (!hasTr('lamp') || (st.lampGen||0) === maxGen()) return;
    st.lampGen = maxGen();
    st.coins += 2000;
    alive().forEach(m=>{ m.happy = clamp(m.happy+5, 0, 100); });
    sfx('gift'); toast('أمنية المصباح: ٢٠٠٠ كوينز و سعادة للكل');
    save(); return;
  }
  if (id.indexOf('dec_')===0 && ui.decId){ answerDecision(ui.decId, +id.slice(4)); return; }
  if (id==='res_ok'){ closeResult(); return; }
  if (id==='decskip'){ closeSheet(); return; }
  if (id==='cust' && m){ openSheet('custom'); return; }
  if (id==='marry' && m){ openPartner(m); return; }
  if (id==='single' && m){ m.staySingle = !m.staySingle; sfx('pop'); save(); return; }
  if (id==='dieask' && m){ ui.confirm = {mid:m.id}; openSheet('confirm'); return; }
  if (id==='dieno'){ ui.confirm = null; openSheet('member'); return; }
  if (id==='dieyes'){ const mm = byId(ui.confirm && ui.confirm.mid); ui.confirm = null; if (mm && !mm.dead){ die(mm); ui.sel = mm; openSheet('member'); } else closeSheet(); return; }
  if (id==='baby' && m && m.coupleId){ openBaby(m.coupleId); return; }
  if (id.indexOf('pick')===0 && m){ const i = +id.slice(4); if (ui.cands && ui.cands[i]) marry(m, ui.cands[i]); return; }
  if (id.indexOf('name')===0 && id!=='nameX'){ const i = +id.slice(4); if (ui.nameCands && ui.nameCands[i]) confirmBaby(ui.nameCands[i]); return; }
  if (id==='more'){ ui.namePool += 3; ui.nameCands = babyNameCands(ui.babyGender); sfx('tap'); return; }
  if (id.indexOf('job_')===0){ const k = id.slice(4); const mm = ui.jobFor || ui.sel; if (mm) setJob(mm, k); return; }
  if (id==='house'){ buyHouse(); return; }
  if (id.indexOf('decor_')===0){ const d = DECOR.find(x2=>'decor_'+x2.id===id); if (d) buyDecor(d); return; }
  if (id.indexOf('char_')===0){ const c = CHAR_SHOP.find(x2=>'char_'+x2.id===id); if (c) buyChar(c); return; }
  if (id.indexOf('frame')===0 && m){ m.frame = +id.slice(5); sfx('pop'); save(); return; }
  if (id.indexOf('st')===0 && id!=='stX' && m){ const i = +id.slice(2); if (STICKERS[i]) { m.sticker = STICKERS[i]; sfx('pop'); save(); } return; }
  if (id==='done' && m){ openSheet('member'); return; }
  if (id==='mus'){ const t = clamp((x-(28+120))/((W-56)-240),0,1); st.snd.mus=t; SND.mus=t; if(SND.musGain) SND.musGain.gain.value=t*.16; save(); return; }
  if (id==='sfx'){ const t = clamp((x-(28+120))/((W-56)-240),0,1); st.snd.sfx=t; SND.sfx=t; if(SND.sfxGain) SND.sfxGain.gain.value=t*.9; save(); return; }
  if (id==='mute'){ st.snd.on=!st.snd.on; SND.on=st.snd.on; if(SND.master) SND.master.gain.value=st.snd.on?1:0; save(); sfx('tap'); return; }
}

/* ---------- draw ---------- */
function draw(){
  if (ui.decQueued && !ui.sheet && (st.pending||[]).length){
    ui.decQueued = false; ui.decId = st.pending[0]; ui.sheetAnim = 0; openSheet('decide');
  }
  drawBg();
  drawYard();
  drawTreePanel();
  layout();
  ctx.save();
  ctx.beginPath(); ctx.rect(AREA.x, AREA.y, AREA.w, AREA.h); ctx.clip();
  ctx.translate(view.ox, view.oy); ctx.scale(view.s, view.s);
  drawTree();
  ctx.restore();
  if (view.overX || view.overY){
    ctx.fillStyle='rgba(255,252,244,.94)'; rr(W/2-165, 1000, 330, 40, 20); ctx.fill();
    ctx.strokeStyle='rgba(120,90,70,.22)'; ctx.lineWidth=2; ctx.stroke();
    text(view.overY ? 'اسحب لفوق وتحت تشوف باقي العيلة' : 'اسحب بصباعك تشوف باقي العيلة', W/2, 1021, 17, '#8a7360', 'center', 'normal');
  }
  drawVillageBand();
  drawParts();
  drawHud();
  if (ui.sheet==='member') drawMemberSheet();
  else if (ui.sheet==='partner') drawPartnerSheet();
  else if (ui.sheet==='name') drawNameSheet();
  else if (ui.sheet==='job') drawJobSheet();
  else if (ui.sheet==='shop') drawShopSheet();
  else if (ui.sheet==='set') drawSetSheet();
  else if (ui.sheet==='departed') drawDepartedSheet();
  else if (ui.sheet==='treasure') drawTreasureSheet();
  else if (ui.sheet==='home') drawHomeSheet();
  else if (ui.sheet==='confirm') drawConfirmSheet();
  else if (ui.sheet==='staff') drawStaffSheet();
  else if (ui.sheet==='wish') drawWishSheet();
  else if (ui.sheet==='reset') drawResetSheet();
  else if (ui.sheet==='decide') drawDecideSheet();
  else if (ui.sheet==='result') drawResultSheet();
  else if (ui.sheet==='custom') drawCustomSheet();
  else if (ui.sheet==='story') drawStorySheet();
  else if (ui.sheet==='village'){ drawVillageSheet(false); }
  else if (ui.sheet==='plot'){ drawVillageSheet(true); drawPlotSheet(); }
  else if (ui.sheet==='staffpick'){ drawVillageSheet(true); drawStaffPick(); }
  if (st.over) drawGameOver();
}

function drawGameOver(){
  ctx.fillStyle='rgba(40,28,24,.74)'; ctx.fillRect(0,0,W,H);
  const cw=580, ch=720, cx=W/2, cy=H/2;
  ctx.fillStyle='#fdf6ea'; rr(cx-cw/2, cy-ch/2, cw, ch, 38); ctx.fill();
  ctx.strokeStyle='rgba(120,90,70,.3)'; ctx.lineWidth=4; ctx.stroke();
  text('خلصت اللعبة', cx, cy-ch/2+76, 40, '#8a3a3a');
  text('العيلة أفلسست بعد '+an(3)+' أيام في دين', cx, cy-ch/2+120, 24, '#a05a4a', 'center', 'normal');
  const f = st.members.find(m=>!m.dead) || st.members[0];
  if (f) drawPortrait({gender:f.gender,variant:f.variant||'a',age:f.age,sticker:'none',frame:f.frame||0}, cx, cy-ch/2+226, 58, false);
  const rows = [
    ['اليوم', an(st.day)],
    ['أفراد العيلة', an(alive().length)],
    ['الأجيال', an(maxGen()+1)],
    ['إجمالي اللي كسبناه', fmt(Math.round(st.stats.earned||0))],
    ['قرارات اتاخدت', an(st.stats.dec||0)],
  ];
  rows.forEach((r,i)=>{
    const y = cy-20+i*66;
    ctx.fillStyle='#f4ebdb'; rr(cx-230, y-26, 460, 52, 20); ctx.fill();
    text(r[0], cx+200, y, 21, '#7a6552', 'right', 'normal');
    fitText(r[1], cx-200, y, 24, '#4a3b32', 'left', 260);
  });
  ctx.fillStyle='#f5a24a'; rr(cx-190, cy+ch/2-104, 380, 70, 30); ctx.fill();
  text('ابدأ من جديد', cx, cy+ch/2-68, 29, '#fff8ee');
  hit.over = {x:cx-190, y:cy+ch/2-104, w:380, h:70};
}

/* ---------- loop ---------- */
let last = 0, coinT = 0, saveT = 0, decayT = 0, oldT = 0, storyT = 0, momT = 0;
function tick(ts){
  requestAnimationFrame(tick);
  const t = ts/1000;
  const dt = clamp(t - last, 0, 0.1); last = t; NOW = t;
  if (!st) return;
  if (st.over){ draw(); return; }
  const gain = totalRate()*dt;
  st.coins += gain;
  if (st.stats) st.stats.earned = (st.stats.earned||0) + gain;
  coinT += dt;
  if (coinT > 1.2 && st.members.length){
    coinT = 0;
    const m = st.members[Math.floor(Math.random()*st.members.length)];
    const p = pos[m.id];
    if (p) coinFly(p.x + rnd(-24,24), p.y - 40);
    sfx('coin');
  }
  st.members.slice().forEach(m=>{
    if (m.dead) return;
    m.ageT = (m.ageT||0) + dt;
    if (m.ageT > AGE_SEC){
      m.ageT = 0;
      const before = stageOf(m.age).id;
      m.age++;
      if (m.grief && m.age>=m.lifespan){ die(m); return; }
      const after = stageOf(m.age).id;
      if (before !== after){
        const p = pos[m.id] || {x:360,y:400};
        sparkle(p.x, p.y, 12); sfx('age');
        toast(m.name+' بقى '+stageOf(m.age).label+' ('+an(m.age)+' سنة)');
        addXp(3);
      }
    }
    if (!m._nextBlink || t > m._nextBlink){ m._blinkUntil = t + 0.13; m._nextBlink = t + rnd(2.4, 5.0); }
  });
  decayT += dt;
  if (decayT > 30){ decayT = 0; const vh = villageHappy()*0.12; const fl = hasTr('ring')?60:40; st.members.forEach(m=>{ m.happy = clamp(m.happy - 1 + vh, fl, 100); }); }
  stepWalkers(dt);
  momT += dt;
  if (momT > 3.2){ momT = 0; pickMoment(); }
  oldT += dt;
  if (oldT > 4){ oldT = 0; checkDeaths(); checkDecisions(); }
  st.dayT = (st.dayT||0) + dt;
  if (st.dayT > 150){ st.dayT = 0; st.day++; newDay(); }
  storyT += dt;
  if (storyT > 3){ storyT = 0;
    const s = storyReady();
    if (s && !ui.notified[s.id]){ ui.notified[s.id] = true; toast('فصل جديد في القصة: '+s.title); sfx('gift'); } }
  saveT += dt; if (saveT > 5){ saveT = 0; save(); }
  draw();
}

/* ---------- boot ---------- */
function fitCanvas(){
  const s = Math.min(window.innerWidth/W, window.innerHeight/H);
  cv.style.width = Math.round(W*s)+'px';
  cv.style.height = Math.round(H*s)+'px';
}
function start(){
  load();
  try{ checkTreasures(true); }catch(e){}
  setTimeout(()=>{ try{ checkDeaths(); checkDecisions(); }catch(e){} }, 1500);
  setTimeout(()=>{ try{ if (!ui.sheet && (st.pending||[]).length){ ui.decId = st.pending[0]; ui.sheetAnim = 0; openSheet('decide'); } }catch(e){} }, 2600);
  const away = clamp((Date.now()-(st.lastTs||Date.now()))/1000, 0, 8*3600);
  if (away > 60){
    const g2 = Math.floor(totalRate()*away*0.5);
    if (g2 > 0){ st.coins += g2; setTimeout(()=>toast('العيلة جمعت '+fmt(g2)+' وانتي بعيد'), 700); }
  }
  SND.on = st.snd.on; SND.mus = st.snd.mus; SND.sfx = st.snd.sfx;
  layout();
  window.__fam = {
    get st(){ return st; }, ui, STORY, JOBS, DECOR, HOUSE, CHAR_SHOP,
    buyHouse, buyDecor, buyChar, claimDaily, levelUp, setJob, openPartner, marry,
    cam, view, candidateList, isWidow, density, checkDecisions, answerDecision, decisionInfo, openDecisions, freshRun, openBaby, confirmBaby, openSheet, closeSheet, startStory, advanceStory, layout, zoomAt, cardOf, raiseDay, rateOf, addPending, hit, upkeepDaily, chargeUpkeep, newDay, endRun, plotsCount, TREASURES, checkTreasures, hasTr,
    totalRate, wealth, save, toast, clearFx, maxGen, stageOf, portraitKey,
    set coins(v){ st.coins = v; }, set gems(v){ st.gems = v; }, set crowns(v){ st.crowns = v; },
    addMember, byId, momentOf, pickMoment, villageHappy, draw,
    staffOf, fixNames, repair: ()=>{ st.members.forEach(m=>{ if(m.dead) return; if(!m.lifespan||m.lifespan<m.age) m.lifespan = m.age>=88 ? m.age : Math.max(rollLifespan(m.age), m.age+2); }); }, die, checkDeaths, alive, hireCost, staffBonus, hireWorker, setManager, eligibleManagers, managerFits, ROLES, hireServant, fireServant, makeWish, hostGuest, declineGuest, maxServants, servantsWage, hasServant, get walkers(){ return walkers; }, stepWalkers, get moment(){ return moments; },
  };
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  window.addEventListener('orientationchange', ()=>setTimeout(fitCanvas, 120));
  requestAnimationFrame(tick);
  setInterval(save, 15000);
  document.addEventListener('visibilitychange', ()=>{ if (document.hidden) save(); });
}
loadAssets(start);
