// Made-up shows for the mock-ups, drawn here, and what's on: worked out from the date.
const $=(s,e=document)=>e.querySelector(s), root=document.documentElement, body=document.body;
const rng=(s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hhmm=(m)=>{m=Math.floor(((m%1440)+1440)%1440);return String(m/60|0).padStart(2,"0")+":"+String(m%60).padStart(2,"0")};
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()+d.getSeconds()/60+d.getMilliseconds()/6e4};
const TAU=Math.PI*2;

/* ---------- Made-up shows, drawn here ---------- */
const el=(c,x,y,rx,ry,f,r=0)=>{c.fillStyle=f;c.beginPath();c.ellipse(x,y,rx,ry,r,0,TAU);c.fill()};
const re=(c,x,y,w,h,f,r=0)=>{c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()};
const po=(c,p,f)=>{c.fillStyle=f;c.beginPath();p.forEach((v,i)=>i?c.lineTo(v[0],v[1]):c.moveTo(v[0],v[1]));c.closePath();c.fill()};
const sky=(c,...s)=>{const g=c.createLinearGradient(0,0,0,360);s.forEach((v,i)=>g.addColorStop(i/(s.length-1),v));c.fillStyle=g;c.fillRect(0,0,640,360)};
const wave=(c,y,a,l,p,f)=>{c.fillStyle=f;c.beginPath();c.moveTo(0,360);for(let x=0;x<=640;x+=10)c.lineTo(x,y+Math.sin(x/l+p)*a);c.lineTo(640,360);c.fill()};
const S={
 crumb(c,t){sky(c,"#ffb35c","#ff7f6e","#f7577e");el(c,470,170,66,66,"#fff0b8");
  for(let i=0;i<4;i++){const x=((i*210+t*9)%820)-90;el(c,x,60+i%2*34,54,14,"#ffd9a8");el(c,x+34,50+i%2*34,32,16,"#ffd9a8")}
  wave(c,226,7,46,t*1.1,"#2fa7a0");const b=Math.sin(t*1.6)*9;c.save();c.translate(300,214+b);c.rotate(Math.sin(t*1.6+1)*.07);
  re(c,-5,-138,10,140,"#7a4321");po(c,[[8,-132],[96,-70],[8,-46]],"#fff6e4");po(c,[[8,-108],[62,-78],[8,-70]],"#f7577e");
  c.fillStyle="#d9914e";c.beginPath();c.moveTo(-124,-10);c.lineTo(124,-10);c.quadraticCurveTo(96,58,0,58);c.quadraticCurveTo(-96,58,-124,-10);c.fill();
  for(let i=-4;i<5;i++)el(c,i*24+(i%2)*4,14+Math.abs(i%3)*9,5,5,"#8a4d22");
  el(c,-58,-44,34,34,"#e9b06a");el(c,-72,-28,4,4,"#6b3a18");el(c,-42,-24,5,5,"#6b3a18");el(c,-80,-54,3.5,3.5,"#6b3a18");el(c,-66,-48,7,8,"#fff");el(c,-46,-48,7,8,"#fff");el(c,-64+Math.sin(t)*2,-47,3,4,"#222");el(c,-44+Math.sin(t)*2,-47,3,4,"#222");
  c.strokeStyle="#6b3a18";c.lineWidth=4;c.beginPath();c.arc(-56,-36,11,.3,2.6);c.stroke();po(c,[[-98,-68],[-18,-68],[-34,-92],[-58,-80],[-82,-92]],"#2b2140");c.restore();
  wave(c,250,8,38,-t*1.5,"#23857f");wave(c,292,9,52,t*1.9,"#176a6b")},
 goose(c,t){sky(c,"#141b33","#2a3558","#4a4a66");for(let i=0;i<9;i++){const h=110+i*47%90;re(c,i*76-10,270-h,70,h,"#1b2240");for(let k=0;k<6;k++)if((i*7+k*5)%4<2)re(c,i*76+6+k%2*26,284-h+(k>>1)*28,12,15,"#ffd277")}
  re(c,0,268,640,92,"#23283d");re(c,0,268,640,7,"#3a4058");const x=((t*26)%820)-90;c.fillStyle="rgba(255,226,150,.2)";for(const L of[150,470]){po(c,[[L-12,96],[L+12,96],[L+104,300],[L-104,300]],"rgba(255,226,150,.17)");re(c,L-3,92,6,200,"#0f1326");el(c,L,92,16,9,"#ffe9ad")}
  const s=Math.sin(t*7);c.save();c.translate(x,206+Math.abs(s)*-5);c.strokeStyle="#ff9d3a";c.lineWidth=6;c.beginPath();c.moveTo(-8,60);c.lineTo(-8+s*14,92);c.moveTo(10,60);c.lineTo(10-s*14,92);c.stroke();
  el(c,0,30,46,36,"#f4f4ee");c.lineWidth=20;c.strokeStyle="#f4f4ee";c.beginPath();c.moveTo(28,18);c.quadraticCurveTo(48,-20,38,-50);c.stroke();el(c,42,-54,17,15,"#f4f4ee");po(c,[[54,-60],[84,-50],[54,-46]],"#ff9d3a");el(c,46,-58,3,3,"#111");
  po(c,[[-46,14],[30,2],[42,50],[4,72],[-40,60]],"#b98a55");po(c,[[30,2],[44,-6],[46,20],[34,26]],"#9a6f40");re(c,18,-72,50,8,"#7b5a37",4);re(c,27,-92,32,24,"#8f6a43",6);re(c,27,-78,32,6,"#3b2a1a");c.restore();
  for(let i=0;i<5;i++)el(c,((i*190+t*12)%900)-120,316+i%2*22,150,17,"rgba(180,190,220,.1)")},
 moon(c,t){sky(c,"#05060f","#0b1030","#1a1d4a");const r=rng(4);for(let i=0;i<90;i++){const x=r()*640,y=r()*250,a=.4+.6*Math.abs(Math.sin(t*1.4+i));c.fillStyle=`rgba(255,255,255,${a})`;c.fillRect(x,y,r()*2.4+.6,r()*2.4+.6)}
  el(c,520,86,46,46,"#3b7bd6");el(c,506,72,20,11,"#6fc487",.4);el(c,536,100,15,9,"#6fc487",-.3);el(c,538,80,46,46,"rgba(5,6,15,.45)");
  el(c,320,560,560,300,"#c9c6d8");for(const[x,y,w]of[[120,318,40],[270,338,58],[480,322,46],[600,340,30],[380,296,20]])el(c,x,y,w,w*.24,"#a5a2b9");
  const k=Math.sin(t*3.2);c.save();c.translate(230+Math.sin(t*.3)*60,262);re(c,-15,-54,30,46,"#ff7b54",9);re(c,-13,-12,10,24,"#d95a36",4);re(c,4,-12,10,24,"#d95a36",4);el(c,0,-72,23,22,"#f1f1f7");el(c,4,-72,15,13,"#26305e");el(c,9,-77,4,3,"#fff");re(c,-24,-50,11,28,"#c9472a",4);
  c.translate(12,-34);c.rotate(-.5+k*.32);re(c,-2,-6,5,66,"#8a5a34");po(c,[[-13,58],[14,58],[21,82],[-20,82]],"#ffd277");c.restore();
  for(let i=0;i<14;i++){const p=(t*.7+i/14)%1;el(c,290+Math.sin(t*.3)*60+p*80,296-Math.sin(p*3)*34-i%3*6,2.4*(1-p)+.6,2.4*(1-p)+.6,`rgba(230,228,244,${1-p})`)}},
 blade(c,t){sky(c,"#3b0a1e","#b8262f","#ff8a3d");el(c,320,196,112,112,"#ffe2a6");for(let i=0;i<5;i++)re(c,-20+i*30-(t*4)%60,120+i*22,700,3,"rgba(120,14,30,.35)");wave(c,252,9,90,.6,"#4a0c1b");
  const f=t%6;const d=f>4.4?Math.min(1,(f-4.4)*5):0;for(const s of[-1,1]){c.save();c.translate(320+s*(124-d*160),262);c.scale(-s,1);po(c,[[-15,0],[-24,-54],[-10,-88],[12,-88],[22,-50],[18,0]],"#16060c");el(c,2,-100,13,14,"#16060c");po(c,[[-30,-98],[2,-126],[32,-98]],"#16060c");c.strokeStyle=d?"#fff":"#16060c";c.lineWidth=4;c.beginPath();c.moveTo(14,-58);c.lineTo(d?84:-30,d?-76:-34);c.stroke();c.restore()}
  c.strokeStyle="#12040a";c.lineWidth=3;c.beginPath();for(let i=0;i<150;i++){const x=i*4.4,h=30+i*37%34,w=Math.sin(t*1.8+x*.02)*13;c.moveTo(x,360);c.quadraticCurveTo(x,320,x+w,330-h)}c.stroke();
  for(let i=0;i<16;i++){const x=(i*97+t*58)%700-30,y=(i*53+t*24)%330;el(c,x,y,6,3,"#ffc2cc",t*2+i)}if(f>4.55&&f<4.72){c.fillStyle="#fff";c.fillRect(0,0,640,360);po(c,[[60,300],[580,40],[592,48]],"#b8262f")}},
 tram(c,t){sky(c,"#0b1626","#16304a","#28506a");for(const[v,k,col]of[[6,0,"#12263b"],[14,1,"#0d1b2c"]])for(let i=0;i<14;i++){const x=((i*86-t*v)%1204+1204)%1204-90,h=100+(i*61+k*40)%110;re(c,x,276-h,74,h,col);for(let j=0;j<8;j++)if((i*3+j*7)%5<2)re(c,x+10+j%3*20,290-h+(j/3|0)*26,9,13,k?"#ffc56b":"#7a8f94")}
  re(c,0,272,640,90,"#0a1420");const b=Math.sin(t*9)*.8;c.save();c.translate(0,b);re(c,110,150,420,118,"#b8372f",16);re(c,110,206,420,12,"#ffe6b8");re(c,128,164,384,40,"#2a1512",6);for(let i=0;i<6;i++){re(c,134+i*63,167,54,34,"#ffe2a0",4);if(i%5!==2){el(c,160+i*63,186,9,9,"#3b2030");re(c,149+i*63,191,22,10,"#3b2030",4)}}re(c,230,122,180,14,"#3a1613",5);c.strokeStyle="#9fb4c0";c.lineWidth=3;c.beginPath();c.moveTo(320,122);c.lineTo(296,98);c.lineTo(330,76);c.stroke();for(const x of[186,226,414,454])el(c,x,268,15,15,"#11151c");el(c,527,226,8,8,"#fff6cf");c.restore();re(c,0,74,640,2,"#9fb4c0");
  po(c,[[532,220],[640,196],[640,290],[532,234]],"rgba(255,240,190,.2)");for(let i=0;i<6;i++)re(c,134+i*63+Math.sin(t*3+i)*3,290,50,60,"rgba(255,214,140,.13)");
  c.strokeStyle="rgba(190,220,240,.34)";c.lineWidth=1.4;c.beginPath();for(let i=0;i<110;i++){const x=(i*71+t*-120)%700,y=(i*113+t*620)%380;const X=x<0?x+700:x;c.moveTo(X,y);c.lineTo(X-6,y+20)}c.stroke()},
 winter(c,t){sky(c,"#1b2a4e","#4d6a96","#e7b9a9");el(c,120,84,26,26,"#fff5da");po(c,[[0,230],[130,110],[260,230]],"#7f97bd");po(c,[[160,240],[340,90],[520,240]],"#93a9ca");po(c,[[340,90],[306,120],[336,126],[352,116],[378,122]],"#fff");po(c,[[400,240],[560,130],[700,240]],"#7f97bd");
  wave(c,236,12,110,.4,"#dfe9f5");for(let i=0;i<9;i++){const x=20+i*78,y=236+i*29%20;po(c,[[x-20,y],[x,y-64],[x+20,y]],"#2b4a5c");po(c,[[x-9,y-36],[x,y-64],[x+9,y-36]],"#f2f7fc")}wave(c,280,10,84,2,"#f5f9fe");
  re(c,404,214,112,66,"#6b4028");po(c,[[390,220],[460,166],[530,220]],"#f7fbff");re(c,424,234,26,22,"#ffcf70");re(c,470,236,24,44,"#40230f");re(c,492,168,14,28,"#4a2b19");for(let i=0;i<5;i++){const p=(t*.24+i/5)%1;el(c,500+Math.sin(p*5+i)*9+p*22,164-p*84,6+p*15,6+p*12,`rgba(245,245,250,${.6*(1-p)})`)}
  const x=((t*20)%760)-60;c.save();c.translate(x,304+Math.sin(x/26)*5);el(c,0,0,21,9,"#e2702e");el(c,-29,-4,15,6,"#e2702e",-.3);el(c,-40,-8,5,4,"#fff");po(c,[[14,-4],[38,0],[20,8]],"#e2702e");po(c,[[16,-6],[20,-18],[26,-5]],"#e2702e");re(c,-12,6,4,12,"#8c3f15");re(c,10,6,4,12,"#8c3f15");c.restore();
  for(let i=0;i<80;i++){const y=(i*47+t*(26+i%5*9))%370,X=(i*83+Math.sin(t+i)*16)%650;el(c,X,y,1.4+i%3,1.4+i%3,"rgba(255,255,255,.85)")}},
 garden(c,t){sky(c,"#8fd6ff","#d6f3ff","#fdf6cf");el(c,540,70,42,42,"#ffdc6b");wave(c,220,16,120,1,"#9bd67d");wave(c,262,10,90,3,"#74bd5b");for(let i=0;i<15;i++){const x=20+i*44,h=64+i*31%62,w=Math.sin(t*1.3+i*.7)*8,Y=346,col=["#ff6f91","#ffb84d","#b57bff","#fff","#ff5a5a"][i%5];c.strokeStyle="#3f8a3c";c.lineWidth=5;c.beginPath();c.moveTo(x,Y);c.quadraticCurveTo(x,Y-h/2,x+w,Y-h);c.stroke();el(c,x+9,Y-h*.4,12,5,"#4fa049",-.5);for(let k=0;k<6;k++)el(c,x+w+Math.cos(k*TAU/6+t*.2)*13,Y-h+Math.sin(k*TAU/6+t*.2)*13,9,9,col);el(c,x+w,Y-h,8,8,"#ffd94f")}
  const bx=320+Math.sin(t*.7)*240,by=170+Math.sin(t*2.1)*44;el(c,bx-5,by-13,9,12,"rgba(255,255,255,.85)",-.4+Math.sin(t*40)*.2);el(c,bx+6,by-13,9,12,"rgba(255,255,255,.85)",.4);el(c,bx,by,19,13,"#ffcc33");re(c,bx-6,by-12,5,24,"#3b2a10");re(c,bx+5,by-11,5,22,"#3b2a10");el(c,bx+Math.sign(Math.cos(t*.7))*13,by-3,2.4,2.4,"#111")},
 toast(c,t){sky(c,"#ffe1a8","#ffc27a");for(let i=0;i<9;i++)for(let j=0;j<4;j++)re(c,i*74+(j%2)*37-37,j*62,70,58,"rgba(255,255,255,.24)",4);re(c,0,250,640,110,"#7c4a3a");re(c,0,244,640,16,"#a56a50");
  for(const[x,s,p]of[[110,.72,1],[530,.72,2.4],[320,1.2,0]]){const j=(t*.8+p)%2.4,h=j<.8?Math.sin(j/.8*Math.PI)*110:0;c.save();c.translate(x,252);c.scale(s,s);for(const k of[-22,20])re(c,k-17,-108-h+(k>0?8:0),34,46,"#d99a4e",10),re(c,k-12,-103-h+(k>0?8:0),24,36,"#f3cd8a",7);re(c,-66,-86,132,88,"#d3dbe4",22);re(c,-66,-22,132,24,"#9facb9",10);re(c,-46,-84,92,7,"#56616d",3);el(c,-24,-46,12,12,"#ff3b2f");el(c,24,-46,12,12,"#ff3b2f");el(c,-24+Math.sin(t*2+p)*4,-45,5,5,"#2b0805");el(c,24+Math.sin(t*2+p)*4,-45,5,5,"#2b0805");c.strokeStyle="#39424d";c.lineWidth=6;c.beginPath();c.moveTo(-40,-66);c.lineTo(-14,-57);c.moveTo(40,-66);c.lineTo(14,-57);c.moveTo(-20,-24);c.lineTo(20,-24);c.stroke();c.restore()}},
};
const SHOWS=[
 {id:"crumb",name:"Captain Crumb",kind:"cartoon",len:11,eps:64},
 {id:"goose",name:"Goose on the Case",kind:"cartoon",len:22,eps:90},
 {id:"moon",name:"Moon Janitor",kind:"anime",len:24,eps:24,story:1,seen:14},
 {id:"blade",name:"Ninefold Blade",kind:"anime",len:24,eps:52,story:1,seen:52},
 {id:"garden",name:"Grandma's Garden",kind:"cozy",len:28,eps:30},
 {id:"toast",name:"Toaster Uprising",kind:"anime",len:23,eps:12,story:1,seen:0},
 {id:"tram",name:"The Night Tram",kind:"film",len:104},
 {id:"winter",name:"A Very Long Winter",kind:"film",len:91},
];
const show=(id)=>SHOWS.find(s=>s.id===id);
const opt={eps:"seen",first:"yes",sleep:"never",old:"bit",hello:"switch",own1:null,own2:null};
let channels=[
 {n:1,name:"Everything",shows:SHOWS.map(s=>s.id)},
 {n:2,name:"Cartoons",shows:["crumb","goose","crumb"]},
 {n:3,name:"Anime",shows:["blade","moon","toast"]},
 {n:4,name:"Late films",shows:["tram","winter"]},
 {n:5,name:"Openings",music:1,shows:["blade","moon","toast","crumb"]},
 {n:6,name:"Slow and cozy",shows:["garden","winter","garden"]},
 {n:7,name:"Goose, always",shows:["goose"]},
];

/* ---------- What's on: the same all day, worked out from the date ---------- */
let plans={};
const allowed=(ch,s)=>!s.story||s.seen||ch.all?.includes(s.id)||opt.eps==="new"||opt.first==="yes";
function plan(ch){
  if(plans[ch.n])return plans[ch.n];
  const d=new Date(),r=rng(d.getFullYear()*1e4+d.getMonth()*100+d.getDate()+ch.n*7919);
  const ids=ch.shows.filter(id=>allowed(ch,show(id)));const list=[];let at=-r()*20,last=null;
  while(at<1600&&ids.length){
    let id=ids[r()*ids.length|0];if(id===last&&new Set(ids).size>1)id=ids[(ids.indexOf(id)+1)%ids.length];last=id;const s=show(id),roll=r();
    const len=ch.music?1.5:s.len;let what="Film";
    if(ch.music)what=(roll<.6?"Opening ":"Ending ")+(1+(roll*9|0)%3);
    else if(s.kind!=="film"){const all=!s.story||ch.all?.includes(id)||opt.eps==="new",max=all?s.eps:Math.max(1,s.seen);what="Episode "+(1+(roll*max|0));if(s.story&&!s.seen&&!all)what="Episode 1, a taster"}
    list.push({s,what,at,len});at+=len+(ch.music?0:.5);
  }
  return plans[ch.n]=list;
}
const find=(ch,m=nowMin())=>{const p=plan(ch);let i=p.findIndex(x=>x.at+x.len+.5>m);return{p,i,x:p[i]}};

