/* ---------- What's really on (in the app, instead of the made-up shows in tv/shows.js) ----------
   Everything comes from the app's page round this one (src/tv/engine.ts), called `host` here. */
const host=parent.__tv;

/* The small one on the home page draws less often, and nothing at all while nobody can see it. */
const everyFrame=window.requestAnimationFrame.bind(window),held=[];let frameAt=0,frameN=0;
window.requestAnimationFrame=(f)=>everyFrame(function turn(t){const p=host.pace();if(!p)return void held.push(f);if(t!==frameAt){frameAt=t;frameN++}if(frameN%p)return void everyFrame(turn);f(t)});
const carryOn=()=>held.splice(0).forEach(f=>everyFrame(f));

/* ---------- Shows and channels ---------- */
let T0=0;const nowMin=()=>(Date.now()/1000-T0)/60;
const SHOWS=[],byId={},opt={eps:"seen",first:"yes",sleep:"never",old:"bit",hello:"switch",own1:null,own2:null,home:"live"};
let channels=[],plans={},pin=null;
const show=(id)=>byId[id]??{id,name:"Something"};
/** Takes over what the app knows. A TV day starts at 5, so its minutes go on past midnight. */
function take(d){const day=new Date((d.now-5*3600)*1000);day.setHours(0,0,0,0);T0=day/1000;SHOWS.length=0;
  for(const e of d.diary.entries)byId[e.title]??={id:e.title,name:e.name};
  for(const s of d.shows){const o=byId[s.id]={id:s.id,name:s.name,kind:s.movie?"film":s.kind,eps:s.episodes,seen:s.seen,story:!s.movie&&!s.anyOrder?1:0,mode:s.mode,movie:s.movie};if(!s.hidden)SHOWS.push(o)}
  SHOWS.sort((a,b)=>a.movie-b.movie||a.name.localeCompare(b.name));
  channels=d.channels.filter(c=>c.on.length&&!c.off).map(c=>({n:c.number,name:c.name,key:c.key,own:c.own,music:c.songs?1:0,shows:c.shows,list:c.on.map(p=>({s:show(p.title),what:p.what,at:(p.at-T0)/60,len:p.len/60,start:p.at,file:p.file,path:p.path,from:p.from}))}));opt.eps=d.rules.eps;opt.first=d.rules.first}
const plan=(ch)=>ch.list;
const find=(ch,m)=>{const p=ch.list;if(pin&&rewound&&m==null&&ch.key===pin.key)return{p,i:p.findIndex(x=>x.start===pin.x.start),x:pin.x};const t=m??nowMin();let i=p.findIndex(x=>x.at+x.len>t);if(i<0)i=p.length-1;return{p:i===p.length-1?[...p,p[0]]:p,i,x:p[i]}};

/* ---------- Their pictures ---------- */
const stills={};
function still(id){let i=stills[id];if(!i){i=stills[id]=new Image;i.crossOrigin="anonymous";i.onload=()=>{i.ok=1;for(const c of document.querySelectorAll(`canvas[data-c="${id}"]`))S[id](c.getContext("2d"),0)};const u=host.image(+id);if(u)i.src=u}return i.ok?i:null}
const looking=()=>{let i;try{i=shown}catch{i=cur}return channels[i]};
/** The show, as the TVs draw it: moving, from the small picture, where it's what this TV plays; else a picture of it. */
const S=new Proxy({},{get:(_,id)=>(c,t=0)=>{
  if(c.canvas.id==="pic"){const x=find(looking()).x,p=host.picture(x);if(p){c.drawImage(p,0,0,640,360);return}}
  c.fillStyle="#0c0a14";c.fillRect(0,0,640,360);const i=still(id);if(!i)return;
  const z=1.06+.05*Math.sin(t/9),k=Math.max(640/i.naturalWidth,360/i.naturalHeight)*z,w=i.naturalWidth*k,h=i.naturalHeight*k;c.drawImage(i,(640-w)*(.5+.4*Math.sin(t/13)),(360-h)*(h>w?.25:.5),w,h);
  if(c.canvas.id==="pic"){c.fillStyle="rgba(6,4,12,.5)";c.fillRect(0,0,640,360)}}});

/* ---------- What the paper and the teacher say about them ---------- */
const luck=(id,n)=>((id*2654435761>>>0)^(T0/86400|0)*97)%n;
const PRESS=[(n)=>[`${n} on again, sofa prepared`,"Cushions called up early",`It was announced at short notice that ${n} would be on, and it is. The sofa has been told. Two cushions reported for duty and a third was found under the blanket. Neighbours describe the evening as promising. A biscuit that had been kept for later was asked to come forward. The weather outside is said to exist. Nobody has checked. We will report again after the next episode, unless there is another one straight after it.`],
  (n)=>[`Local viewer has seen ${n} before`,"Watches it anyway, all of it",`Asked why, the viewer pointed at the screen and said this was a good bit. It was. ${n} went on as it always does, and so did the viewer, who knew every word and moved their lips. Experts call this perfectly healthy. The tea went cold at the same place as last time. A plan to go to bed early was read out and then folded up. More good bits are expected within the hour.`],
  (n)=>[`Experts divided over ${n}`,"One half wants popcorn",`A meeting about ${n} ended without a result, as it was still on and everybody was watching. The chair was moved closer, twice. One expert laughed and said it was a cough. The other half wanted popcorn and got it. Minutes were not taken, only spent. A second meeting is planned for the next episode, and a third for the one after that. Shoes were found by the door this morning, so everybody must have stayed.`],
  (n)=>[`${n} spotted on television`,"Witness did not look away",`The sighting was made from a distance of about three metres. ${n} appeared shortly after the last thing ended and has been there since. The witness, who is under a blanket, has not looked away and cannot describe the room. A phone rang and was allowed to. Traces of crisps lead to the scene and end there. The remote control is still missing and is believed to be underneath somebody.`],
  (n)=>[`Town quiet, ${n} blamed`,"Streets empty, windows blue",`The streets were empty last night and every window had the same blue light in it. ${n} is thought to be behind this. A cat crossed the square without being told how lovely it was. The bakery sold out of everything that can be eaten with one hand. The mayor could not be reached, but a voice behind the door said ssh. Things are expected to go back to normal, although nobody has asked for that.`],
  (n)=>[`Just one more ${n}, says man on sofa`,"Clock turned to the wall",`The promise was made at nine, at ten and again at a quarter past eleven. It has been kept each time, and then made again. ${n} did nothing to stop it. The clock has been turned to the wall, where it is said to be thinking. Pyjamas were put on during the credits in under a minute, which is a record for this paper. Readers who are still up are asked to keep each other company.`]];
const news=(id)=>PRESS[luck(id,PRESS.length)](show(id).name);
const MARKS=[["A","Watched to the end."],["B+","Good. Sit up straight."],["A-","Only one yawn."],["A+","Again, please!"],["B","Homework first."],["A","Shared the popcorn."],["C","Talked during class."],["A","Nice drawing, too."]],grade=(id)=>MARKS[luck(id,MARKS.length)];
take(host.data());
