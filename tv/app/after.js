/* ---------- In the app ----------
   The last script of the page: everything the mock-up only pretended (sound, the diary, own channels, what's remembered), and the hole
   the real video shows through. `host` is src/tv/engine.ts; what it can do here is `tvPage`, at the end. */
(()=>{
const K=typeof flap==="function"?"hollow":typeof through==="function"?"snowdin":"neon",panel=$(K==="hollow"?"#flap":"#menu"),OPEN=K==="hollow"?"has-flap":"has-menu",looks=K==="hollow"?all:TVS;
const openMenu=(o)=>K==="hollow"?flap(o):menu(o),drawPanel=()=>K==="hollow"?drawFlap():drawMenu(),tell=(m)=>K==="hollow"?toast(m):say(K==="snowdin"?"* "+m:m);
const esc=(s)=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const ground=document.createElement("div");ground.id="ground";body.prepend(ground);
const setShown=(i)=>{if(K!=="hollow")shown=i};

/* ---------- What it remembers ---------- */
const SHARED=["eps","first","sleep","zap","own1","own2","tv"];
const kept=()=>({tv:L.id,at:K==="hollow"?changed:dressed,opt:Object.fromEntries(Object.entries(opt).filter(([k])=>!SHARED.includes(k)))});
function remember(){const now=JSON.stringify(kept());if(now!==remember.was){if(remember.was)host.keep(JSON.parse(now));remember.was=now}}
{const s=host.kept();for(const[k,v]of Object.entries(s?.opt??{}))if(k in opt&&!SHARED.includes(k)){if(k==="zaps"){for(const l of looks)if(l.zaps?.[v[l.id]])opt.zaps[l.id]=v[l.id]}else if(typeof v==="string")opt[k]=v}
  // (An option from an older version that isn't there any more: back to the usual one.)
  const first=looks.find(l=>l.id===s?.tv)??L;const i=channels.findIndex(c=>c.key===host.state().channel);cur=i<0?0:i;setShown(cur);
  if(K==="hollow"){dress(first);if(s?.at)changed=s.at;own()}else{if(first!==L||K==="snowdin")dress(first);if(s?.at)dressed=s.at;if(typeof apply==="function")apply()}
  if(!host.state().on&&on){on=false;body.classList.add("off");offAt0();}caption()}
function offAt0(){if(K!=="hollow"){offAt=-1e6;lit=0;labels()}}
setInterval(remember,1000);

/* ---------- The app does these ---------- */
note=()=>{};
proper=()=>{if(!on||empty!=null)return;const x=find(channels[cur]).x;host.proper(x.file,at(x))};
/** Where in its file a programme is right now. */
const at=(x)=>x.from+Math.max(0,rewound&&pinned?.x===x?(Date.now()-rewoundAt)/1000:Date.now()/1000-x.start);
restart=()=>{if(empty!=null||!on)return;if(rewound){rewound=0;pinned=null}else{pinned={key:channels[cur].key,x:find(channels[cur]).x};rewound=1;rewoundAt=Date.now()}if(K==="hollow")toast(rewound?"From the beginning. Press again to go back to what's on now.":"Back to what's on now");info()};
const home0=home;home=(to)=>{if(to)host.leave();else host.open()};
const tune0=tune;tune=(...a)=>{pinned=null;return tune0(...a)};
/** It's off until somebody switches it on: a click on the screen does, and it says so. */
const click0=tv.onclick;tv.onclick=(e)=>{if(!isHome()&&!on&&!e.target.closest("[data-n]")&&!tv.classList.contains("is-guide"))return power();click0(e)};
const darkWords=looks.map(l=>[l,l.darkSay?"darkSay":"asleep",l.darkSay??l.asleep]).filter(([,,w])=>w);
const howOn=()=>{const pad=body.classList.contains("pad");for(const[l,k,w]of darkWords)l[k]=pad?w:k==="asleep"?w+" Click the screen to switch it on.":"Click the screen to switch it on. "+w};howOn();
let dark1=0;const sayDark=()=>{if(K!=="hollow")return;clearTimeout(dark1);dark1=setTimeout(()=>{if(!on&&!isHome()&&!body.classList.contains("pad")&&!body.classList.contains(OPEN))tell("It's off. Click the screen to switch it on.")},1100)};
const power0=power;power=()=>{pinned=null;power0();host.changed({channel:channels[cur].key,on})};

/* ---------- Louder, quieter ---------- */
const vol=document.createElement("div");vol.className="vol";$("#osd").append(vol);let volT=0;
function loud(v,quiet){const s=host.volume(v,quiet);vol.classList.toggle("shh",s.muted);vol.innerHTML=Array.from({length:10},(_,i)=>`<i class="${s.volume>=i*10+10?"on":s.volume>i*10?"half":""}"></i>`).join("")+`<b>${s.muted?"Shh":s.volume}</b>`;$("#osd").classList.add("show-vol");clearTimeout(volT);volT=setTimeout(()=>$("#osd").classList.remove("show-vol"),1500);const r=$("#loud");if(r)knob(r,s)}
function knob(r,s){r.value=s.muted?0:s.volume;r.style.setProperty("--v",r.value+"%")}
const louder=(by)=>{const s=host.state();loud(Math.max(0,Math.min(100,(s.muted&&by>0?s.volume:s.volume)+by)),false)},hush1=()=>loud(null,!host.state().muted);
{const f=document.createElement("label");f.className="volk";f.innerHTML=`<kbd>◄►</kbd><input id="loud" type="range" min="0" max="100" step="5" aria-label="How loud">`;$("#keys").insertBefore(f,$("#keys").children[1]);knob($("#loud"),host.state());$("#loud").oninput=(e)=>loud(+e.target.value,false);$("#loud").onchange=(e)=>e.target.blur();
  const b=document.createElement("button");b.innerHTML="<kbd>F11</kbd>Full screen";b.dataset.k="full";$("#keys").append(b);$("#keys").addEventListener("click",(e)=>{if(e.target.closest("[data-k=full]"))host.fullscreen()})}
/** The row of keys is as wide as it is: in a narrow window it's drawn smaller, instead of losing its end. */
function fitKeys(){const k=$("#keys");k.style.zoom=1;const w=Math.max(k.scrollWidth,k.offsetWidth);k.style.zoom=w?Math.min(1,(innerWidth-28)/w):1}
addEventListener("resize",fitKeys);document.fonts.ready.then(fitKeys);

/* ---------- The options' own pages ---------- */
const H1=(s,b)=>K==="hollow"?`<header>${b?'<button class="x" data-p="main" aria-label="Back">‹</button>':""}<h2>${s}</h2><button class="x" data-p="close" aria-label="Close">×</button></header>`:`<header>${b?'<button class="x" data-p="main" aria-label="Back">&lt;</button>':""}<span>${K==="snowdin"?"* ":""}${s}</span><button class="x" data-p="close" aria-label="Close">${K==="snowdin"?"X":"x"}</button></header>`;
const GO=(p,t,s)=>K==="hollow"?`<button class="go" data-p="${p}"><div><strong>${t}</strong><span>${s}</span></div>›</button>`:`<button class="go" data-p="${p}"><span>${t}<small>${s}</small></span>${K==="snowdin"?'<i class="heart"></i>':""}</button>`;
const SEG=(name,now,v)=>`<div class="seg">${v.map(([a,l])=>`<button data-x="${name}" data-v="${a}" aria-pressed="${now===a}">${l}</button>`).join("")}</div>`;
const span=(s)=>s<60?`${Math.round(s)} s`:s<5400?`${Math.round(s/60)} min`:`${(s/3600).toFixed(1)} hours`,when=(s)=>{const d=new Date(s*1000),n=new Date;return(d.toDateString()===n.toDateString()?"":d.toLocaleDateString("en-GB",{day:"numeric",month:"short"})+" ")+hhmm(d.getHours()*60+d.getMinutes())};
const FIND=(q)=>`<input class="name find" data-find placeholder="Find a show" value="${esc(q)}" aria-label="Find a show">`;let find1="",sure="";
const PAGES={
  diary(){const d=host.data().diary;return H1("TV diary",1)+`<div class="in"><p class="none" style="padding:0 0 4px">Only for the TV. None of it counts in your Watch time, your history or where you are in a show.</p>${d.entries.length?(K==="hollow"?`<div class="sum"><div><b>${span(d.seconds)}</b>altogether</div><div><b>${span(d.today)}</b>today</div><div><b>${esc(d.top?.[1]??"")}</b>on the most</div></div>`:`<div class="stat"><span>Altogether<b> ${span(d.seconds)}</b></span><span>Today<b> ${span(d.today)}</b></span><span style="grid-column:1/-1">On the most<b> ${esc(d.top?.[1]??"")}</b></span></div>`)+d.entries.map(e=>`<div class="log"><span>${when(e.at)}</span><span>${K==="hollow"?`<strong>${esc(e.name)}</strong>`:esc(e.name)}<small>${esc(e.what)}, ${e.seconds<60?"zapped past":span(e.seconds)}</small></span><button data-x="watch" data-v="${e.file}">Watch it</button></div>`).join(""):`<p class="none">Nothing yet. It's written down as you watch.</p>`}</div>`},
  may(){const q=find1.toLowerCase(),list=everyShow.filter(s=>!s.hidden&&s.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name));return H1("What may be on",1)+`<div class="in"><p class="none" style="padding:0 0 4px">Seen something elsewhere? Say so once, and all of it may be on, on every channel. Nothing changes in your library.</p>${FIND(find1)}${list.map(s=>`<div class="may"><div class="row"><span>${esc(s.name)}<small>${s.movie?"Film":s.anyOrder?"No story to spoil":s.seen===s.episodes?"Seen all of it here":s.seen?`Seen ${s.seen} of ${s.episodes} here`:"Not started here"}</small></span></div>${SEG("mode:"+s.id,s.mode,s.movie?[["all","I've seen it"],["seen","Not yet"],["off","Never"]]:[["all",s.anyOrder?"Any episode":"I've seen it all"],["seen","What I've seen here"],["off","Never"]])}</div>`).join("")||'<p class="none">Nothing called that.</p>'}</div>`},
  channels(){return H1("Channels",1)+`<div class="in">${everyChannel.map(c=>`<div class="may"><div class="row"><span><em>${c.number}</em>${esc(c.name)}<small>${c.on.length?`${c.shows.length} ${c.shows.length===1?"show":"shows"}`:"Nothing on it right now"}</small></span></div>${SEG("ch:"+c.key,c.off?"off":"on",[["on","On"],["off","Put away"]])}${c.own?`<div class="seg"><button data-x="edit" data-v="${c.own}">Change it</button><button data-x="drop" data-v="${c.own}" class="${sure===String(c.own)?"sure":""}">${sure===String(c.own)?"Really take it down?":"Take it down"}</button></div>`:""}</div>`).join("")}</div>`}};
function added(){if(page==="main"){const d=$("[data-p=diary]",panel);if(d&&!$("[data-p=may]",panel))d.insertAdjacentHTML("beforebegin",GO("channels","Channels","Put some away, change your own")+GO("may","What may be on","Seen elsewhere, or never"));}
  if(page==="build"){const n=$(".name",panel);n?.insertAdjacentHTML("afterend",FIND(find1));sift();const b=$("[data-p=save]",panel);if(b&&draft?.id&&!b.disabled)b.textContent="Save it"}}
/** Only the shows with what's typed in their name (the ones already picked stay). */
function sift(){const q=find1.toLowerCase();for(const b of panel.querySelectorAll(".pick")){const hide=q&&!show(b.dataset.s).name.toLowerCase().includes(q)&&b.getAttribute("aria-pressed")!=="true";b.style.display=hide?"none":"";const n=b.nextElementSibling;if(n?.classList.contains("sub"))n.style.display=hide?"none":""}}
{const draw=K==="hollow"?drawFlap:drawMenu,mine=()=>{const keep=$(".in",panel)?.scrollTop??0,f=document.activeElement?.matches?.("[data-find]")?document.activeElement.selectionStart:null;if(PAGES[page])panel.innerHTML=PAGES[page]();else{draw();added()}const i=$(".in",panel);if(i)i.scrollTop=keep;if(f!=null){const n=$("[data-find]",panel);n?.focus();n?.setSelectionRange(f,f)}backTo()};if(K==="hollow")drawFlap=mine;else drawMenu=mine}
panel.addEventListener("input",(e)=>{if(e.target.matches("[data-find]")){find1=e.target.value;if(page==="build")sift();else drawPanel()}});
panel.addEventListener("click",async(e)=>{const b=e.target.closest("button");if(!b)return;const{x,v,p}=b.dataset;
  if(p==="save"){e.stopImmediatePropagation();const ids=Object.keys(draft.shows).map(Number),name=$(".name",panel).value.trim()||panel.auto;for(const i of ids)if(draft.shows[i]==="all"&&byId[i]?.mode!=="all")await host.mode(i,"all");const id=await host.saveChannel(draft.id??null,name,ids);draft=null;find1="";openMenu(false);const i=channels.findIndex(c=>c.own===id);if(i>=0)tune(i);else tell("There's nothing on it yet: nothing of these has been seen.");return}
  if(p==="build"&&!draft?.id)find1="";if(p==="may"||p==="channels"){find1="";sure=""}if(p==="main"&&draft?.id)draft=null;
  if(!x)return void setTimeout(rules,0);e.stopImmediatePropagation();
  if(x==="watch")host.proper(+v,null);else if(x.startsWith("mode:")){await host.mode(+x.slice(5),v);drawPanel()}else if(x.startsWith("ch:")){if(v==="off"&&channels.length<2)return tell("One has to stay.");await host.away(x.slice(3),v==="off");drawPanel()}
  else if(x==="edit"){const c=everyChannel.find(c=>c.own===+v);draft={id:c.own,name:c.name,shows:Object.fromEntries(c.shows.map(i=>[i,byId[i]?.mode==="all"?"all":"seen"]))};page="build";find1="";drawPanel();$(".in",panel).scrollTop=0}
  else if(x==="drop"){if(sure!==v){sure=v;return drawPanel()}sure="";await host.dropChannel(+v);drawPanel()}},true);
let ruled=opt.eps+opt.first;function rules(){if(ruled!==opt.eps+opt.first){ruled=opt.eps+opt.first;host.rules(opt.eps,opt.first)}remember()}

/* ---------- Going through the options without a mouse ---------- */
let going=false,last1="";const sign=(b)=>b?JSON.stringify([b.dataset,b.className.split(" ")[0]]):"",spots=()=>[...panel.querySelectorAll("button,input")].filter(b=>!b.disabled&&b.offsetParent!==null);
function stand(b){for(const o of panel.querySelectorAll("[data-at]"))o.removeAttribute("data-at");if(!b)return;b.setAttribute("data-at","");b.focus({preventScroll:true});b.scrollIntoView({block:"nearest"});last1=sign(b);going=true}
function backTo(){if(!going||!body.classList.contains(OPEN))return;const l=spots();stand(l.find(b=>sign(b)===last1)??l.find(b=>b.matches("[aria-pressed=true]"))??first1(l))}
/** The first thing on the page itself, not one of the buttons over it. */
function first1(l){return l.find(b=>b.closest(".in"))??l[0]}
function step(dir){const l=spots(),a=$("[data-at]",panel);if(!a||!l.includes(a))return stand(l.find(b=>b.matches("[aria-pressed=true]"))??first1(l));const r=a.getBoundingClientRect(),v=dir==="up"||dir==="down",s=dir==="down"||dir==="right"?1:-1;let best=null,score=1e9;
  for(const b of l){if(b===a)continue;const q=b.getBoundingClientRect(),d=v?(s>0?q.top-r.top:r.bottom-q.bottom):(s>0?q.left-r.left:r.right-q.right),off=v?Math.max(0,Math.max(q.left-r.right,r.left-q.right))+Math.abs(q.left-r.left)*.1:Math.abs(q.top+q.height/2-r.top-r.height/2);if(d<4||!v&&off>r.height)continue;const w=d+off*(v?.6:3);if(w<score){score=w;best=b}}if(best)stand(best)}
addEventListener("pointerdown",()=>{going=false;for(const o of panel.querySelectorAll("[data-at]"))o.removeAttribute("data-at")},true);
addEventListener("keydown",(e)=>{if(isHome()||e.ctrlKey||e.altKey||e.metaKey)return;const q=e.key.toLowerCase(),typing=e.target.matches?.("input:not([type=range])"),open=body.classList.contains(OPEN),took=()=>{e.preventDefault();e.stopImmediatePropagation()};
  if(q==="f11"){took();return host.fullscreen()}
  if(typing){if(q==="escape"){took();e.target.blur()}else if(q==="arrowdown"||q==="arrowup"){took();step(q.slice(5))}return}
  if(open){if(q.startsWith("arrow")){took();step(q.slice(5))}else if(q==="escape"&&page!=="main"){took();if(draft?.id)draft=null;page="main";drawPanel()}else if(q==="enter"&&$("[data-at]",panel)){took();$("[data-at]",panel).click()}return}
  if(q==="arrowleft"||q==="arrowright"){took();if(!tv.classList.contains("is-guide"))louder(q==="arrowright"?5:-5)}else if(q==="m"){took();hush1()}else if(q==="backspace"){took();home(true)}},true);

/* ---------- The hole ---------- */
let restless=0;const rest=(ms)=>restless=Math.max(restless,performance.now()+ms);
if(K==="hollow"){const s=size;size=()=>{rest(body.classList.contains("now")?60:920);s()}}
if(K==="snowdin"){const v=view,t=through;view=()=>{rest(body.classList.contains("now")?60:780);v()};through=(m)=>{if(flying)return fly(m);rest(560);t(m)}}
/** Snowdin's way in and out: the heart goes from the little TV in the town (or the tab) into the dark, and back to it. */
let flying=false;
function fly(mid){const out=flying==="out",r=host.box()??homeBox(),v=$("#veil"),g=v.getContext("2d"),q=Math.max(4,k*2),w=v.width=Math.ceil(innerWidth/q),h=v.height=Math.ceil(innerHeight/q);v.style.width=w*q+"px";v.style.height=h*q+"px";flying=false;rest(out?760:800);
  const there=[r.left+r.width/2,r.top+r.height*.62],middle=[innerWidth/2,innerHeight/2],[a,b]=out?[middle,there]:[there,middle],to=(p,s)=>`translate(${p[0]}px,${p[1]}px) scale(${s})`,[shutAt,swapAt,openAt]=out?[190,230,260]:[260,500,530],e=document.createElement("i");e.id="fly";body.append(e);
  e.animate([{transform:to(a,.3),opacity:0},{transform:to(a,1.25),opacity:1,offset:.14},{transform:to(a,1),offset:.26,easing:"cubic-bezier(.5,0,.2,1)"},{transform:to(b,1),opacity:1,offset:.8},{transform:to(b,out?.3:1.3),opacity:0}],{duration:out?740:720,fill:"both"}).onfinish=()=>e.remove();
  const t0=performance.now();let gone=false;(function veil1(now=performance.now()){const t=now-t0,p=t<shutAt?t/shutAt:t<openAt?1:Math.max(0,1-(t-openAt)/190);g.clearRect(0,0,w,h);g.fillStyle="#000";if(p>=1)g.fillRect(0,0,w,h);else for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(B4[(y&3)*4+(x&3)]<p)g.fillRect(x,y,1,1);if(!gone&&t>=swapAt){gone=true;mid()}if(!gone||p>0)everyFrame(veil1);else g.clearRect(0,0,w,h)})()}
const moves=()=>performance.now()<restless||K==="neon"&&!!A||body.classList.contains("swap")||body.classList.contains("swapping");
const under=()=>K==="hollow"?["#rooms","#castroom","#sets","#castrim"].map(s=>$(s)):K==="snowdin"?[$("#world")]:[...document.querySelectorAll(".sc")].filter(e=>!(+getComputedStyle(e).zIndex>0));
const round=(x,y,w,h,a,b)=>a>0?`M${x+a} ${y}H${x+w-a}A${a} ${b} 0 0 1 ${x+w} ${y+b}V${y+h-b}A${a} ${b} 0 0 1 ${x+w-a} ${y+h}H${x+a}A${a} ${b} 0 0 1 ${x} ${y+h-b}V${y+b}A${a} ${b} 0 0 1 ${x+a} ${y}Z`:`M${x} ${y}H${x+w}V${y+h}H${x}Z`;
/** A path moved to where it belongs (the outlines of these screens only have M, Q, L, H, V, C and Z, all absolute). */
const moved=(p,x,y)=>p.replace(/([MQLHVCZ])([^MQLHVCZ]*)/g,(_,c,n)=>{const v=n.match(/-?[\d.]+/g)?.map(Number)??[];return c+v.map((q,i)=>(c==="H"?q+x:c==="V"?q+y:q+(i%2?y:x)).toFixed(2)).join(" ")});
let holes=[],live=false;
function open1(r){const w=innerWidth,h=innerHeight,bw=getComputedStyle(tv).borderTopLeftRadius.split(" "),pc1=(v,of)=>v.endsWith("%")?parseFloat(v)/100*of:parseFloat(v)||0,a=pc1(bw[0],r.width),b=pc1(bw[1]??bw[0],r.height);
  const all=`M0 0H${w}V${h}H0Z`;let plain=round(r.left,r.top,r.width,r.height,a,b),far=null;
  if(K==="hollow"){const[x,y,bW,bH]=L.box;far=`M-4000 -4000H6000V6000H-4000Z`+(L.clip&&!wide?moved(L.clip,x,y):round(x,y,bW,bH,wide?0:27,wide?0:27));if(!wide){const m=new DOMMatrix(getComputedStyle(stage).transform);ground.style.clipPath=`path(evenodd,"${all}${round(r.left+4,r.top+4,r.width-8,r.height-8,30*m.a,30*m.a)}")`}}
  holes=under();for(const e of holes)e.style.clipPath=far?`path(evenodd,"${far.replace(/M-4000/,"M-4000")}")`:`path(evenodd,"${all}${plain}")`;
  if(K==="hollow")for(const e of[$("#castroom")]){const l=parseFloat(e.style.left),t=parseFloat(e.style.top);e.style.clipPath=`path(evenodd,"M-4000 -4000H6000V6000H-4000Z${L.clip&&!wide?moved(L.clip,L.box[0]-l,L.box[1]-t):round(L.box[0]-l,L.box[1]-t,L.box[2],L.box[3],27,27)}")`}
  // The lantern's picture has soft edges on its sheet, so its hole has them too.
  if(L.id==="lantern"&&!wide)for(const e of holes){e.style.clipPath="";e.style.mask=`linear-gradient(#000 0 0),linear-gradient(90deg,transparent,#000 1.1% 98.9%,transparent) ${r.left}px ${r.top}px/${r.width}px ${r.height}px no-repeat,linear-gradient(transparent,#000 1.9% 98.1%,transparent) ${r.left}px ${r.top}px/${r.width}px ${r.height}px no-repeat`;e.style.maskComposite="exclude,intersect"}
  if(K!=="hollow"||wide)ground.style.clipPath=`path(evenodd,"${all}${plain}")`;holes.push(ground)}
function shut(){for(const e of holes){e.style.clipPath="";e.style.mask=""}holes=[];if(K==="neon")place()}
/* After every frame of the page: says what should be on, and lets the video through once it is there and nothing moves. */
let words=0,lastX="",lastCh=null,overT=0,small1=true,wasIn=false;
const tagOf=(x,ch)=>x.file+"@"+x.start+(rewound&&pinned?.x===x?"r"+rewoundAt:"");
function after(){const ch=looking(),nx=channels[cur];if(!ch||!nx)return void requestAnimationFrame(after);const big=!isHome(),yes=on&&empty==null,quiet=!moves();
  body.classList.toggle("out-of-home",big&&(K!=="neon"||quiet));
  if(rewound&&pinned&&(Date.now()-rewoundAt)/1000>pinned.x.len*60){rewound=0;pinned=null;if(big)info()}
  const x=find(ch).x,n=find(nx).x,tag=tagOf(x,ch),now=performance.now();noticed(x);
  // What covers the screen between two channels waits for the new picture, like a TV still looking for it.
  if(yes&&now-begunAt<2600&&!host.picture(x)){if(K==="hollow"){const p=(now-fx)/fxMs,hold=L.id==="big"?.3:.92;if(p>hold&&p<1)fx=now-fxMs*hold}else if(zapHow!=="none"){const z=now-zapAt,[,over,done]=L.zaps[zapHow];if(z>=over&&z<done)zapAt=now-over}}
  const to=(x,ch,tag)=>({tag,file:x.file,path:x.path,title:x.s.id,channel:ch.key,at:at(x),start:x.start,len:x.len*60,songs:!!ch.music});
  if(tag!==lastX){if(lastCh===ch.key&&big&&yes&&!rewound)setTimeout(()=>{if(on&&!isHome()){info()}},900);lastX=tag;lastCh=ch.key}
  const through1=big&&yes&&quiet&&!(opt.look==="pixels"),r=through1?tv.getBoundingClientRect():null;
  const talk=big&&tv.classList.contains("show-info"),how=talk+"|"+wide+body.classList.contains("awake")+quiet;
  if(how!==after.how){after.how=how;const b=tv.getBoundingClientRect(),q=$(".info").getBoundingClientRect();words=talk?Math.max(0,Math.min(.6,(b.bottom-q.top+(wide&&body.classList.contains("awake")?30:0))/b.height)):0}
  const ok=host.tick({words,big,quiet,on:yes,now:yes?to(x,ch,tag):null,next:yes?to(n,nx,tagOf(n,nx)):null,rect:r&&{x:r.left/innerWidth,y:r.top/innerHeight,w:r.width/innerWidth,h:r.height/innerHeight,shape:r.width/r.height},ground:big&&quiet,old:K==="hollow"&&opt.old==="lot"&&L.id!=="sheet",pixels:opt.look==="pixels",fade:sleepAt?Math.max(0,Math.min(1,(sleepAt-nowMin())*3)):1});
  if(ok&&r){const k=[r.left,r.top,r.width,r.height,L.id,wide,innerWidth,innerHeight].join();if(!live||k!==after.k){if(live)shut();open1(r);after.k=k}if(!live){live=true;body.classList.add("live")}}else if(live){live=false;body.classList.remove("live");shut()}
  if(channels[cur].key!==after.c){after.c=channels[cur].key;host.changed({channel:after.c,on})}
  requestAnimationFrame(after)}

/* ---------- What the app can do here ---------- */
window.tvPage={
  /** New channels or a new day: stays on the channel it's on. */
  update(){const k=channels[cur]?.key,s=looking()?.key;take(host.data());ruled=opt.eps+opt.first;const i=channels.findIndex(c=>c.key===k);cur=Math.max(0,i);const j=channels.findIndex(c=>c.key===s);setShown(j<0?cur:j);if(i<0&&on)tune0(cur,1);if(body.classList.contains(OPEN)&&!document.activeElement?.matches?.("input"))drawPanel();if(tv.classList.contains("is-guide")){guideAt=Math.min(guideAt,channels.length-1);drawGuide()}caption()},
  /** (The window got bigger just before: the page is done with that first, or it would jump instead of growing.) */
  grow(){if(K==="hollow"){clearTimeout(size.t);void stage.offsetWidth;body.classList.remove("now")}flying="in";home0(false);flying=false;if(!on)sayDark()},shrink(){clearTimeout(dark1);$(".toast")?.classList.remove("on");flying="out";home0(true);flying=false},
  /** Away at once, without a word (something else plays now). */
  drop(){openMenu(false);guide(false);tv.classList.remove("show-info","show-num");wide=false;body.classList.remove("wide");body.classList.add("home","now");if(K==="neon")go(true);else if(K==="snowdin")fit();else size();setTimeout(()=>body.classList.remove("now"),80)},
  fit(){if(K==="neon")go(true);else if(K==="snowdin")fit();else{body.classList.add("now");size();void stage.offsetWidth;body.classList.remove("now")}},
  tune(key){const i=channels.findIndex(c=>c.key===key);if(i>=0){if(!on)power();if(i!==cur)tune(i)}},power:()=>power(),
  carryOn,tell,over(){if(rewound){rewound=0;pinned=null;info()}},
  awake:()=>body.classList.contains("awake"),
  mode:()=>body.classList.contains(OPEN)?"options":tv.classList.contains("is-guide")?"guide":on?wide?"close":"tv":"off",
  pad(on1){body.classList.toggle("pad",on1);howOn()},
  press(b,again){wake();const m=this.mode();
    if(m==="options"){if(["up","down","left","right"].includes(b))step(b);else if(!again&&b==="ok"){const a=$("[data-at]",panel);if(a){going=true;a.matches("input:not([type=range])")?host.type(a.value,(v)=>{const n=$(a.matches("[data-find]")?"[data-find]":".name:not(.find)",panel);if(n){n.value=v;n.dispatchEvent(new Event("input",{bubbles:true}))}}):a.click()}else backTo()}else if(!again&&(b==="back"||b==="menu")){if(page==="main"||b==="menu")openMenu(false);else{draft=draft?.id?null:draft;page="main";drawPanel()}}return}
    if(m==="guide"){if(b==="up"||b==="down"){guideAt=(guideAt+(b==="down"?1:-1)+channels.length)%channels.length;drawGuide()}else if(!again&&b==="ok")tune(guideAt);else if(!again&&(b==="back"||b==="more"))guide(false);return}
    if(b==="left"||b==="right")return louder(b==="right"?5:-5);if(again)return;
    if(m==="off"){if(b==="ok"||b==="l3")power();else if(b==="back")home(true);else if(b==="menu"){openMenu(true);going=true;backTo()}return}
    ({up:()=>tune(cur+1),down:()=>tune(cur-1),ok:lean,more:()=>guide(true),search:restart,view:proper,menu(){openMenu(true);going=true;last1="";backTo()},l3:power,r3:()=>host.fullscreen(),back:()=>wide?lean():home(true)})[b]?.()},
};
addEventListener("resize",()=>rest(160));requestAnimationFrame(after);host.ready(window);
})();
