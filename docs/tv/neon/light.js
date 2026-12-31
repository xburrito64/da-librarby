/* Neon's light: every lamp in the alley is a picture of its own (docs/tv/build/neon.py), added up here on the graphics card. The big
 * screen's light is kept in 8 x 4 patches, so the street gets the colours of what's on, where it's on. Then come the things that move:
 * rings in the puddles, rain, steam and the glow round everything bright. */
const LAMPS = ["room", "edge", "mini", "pink", "bolt", "cyan", "pink2", "steam0", "steam1", "steam2", "vend", "bot", "face"];
const HEAD = `#version 300 es
precision highp float; uniform vec4 uRect; uniform vec2 uRes; in vec2 vP; out vec4 o; const float R=4., VW=27., VH=15.1875, MID=-1.85, G=-5.85, CZ=.8, D=20.;
vec2 at(){ return (vec2(vP.x,1.-vP.y)*uRes-uRect.xy)/uRect.zw; }`;
const ADD = `${HEAD}
uniform sampler2D uLamp[${LAMPS.length}], uScreen, uPatch, uPic; uniform float uL[${LAMPS.length}], uLit; uniform vec3 uC[32], uMini; uniform vec4 uTv; uniform float uMirror;
vec3 lin(vec3 c){ return pow(c,vec3(2.2))*R; }
void main(){ vec2 u=at(), q=clamp(u,.001,.999); vec3 c=vec3(0);
${LAMPS.map((n, i) => `  if(uL[${i}]>.002) c+=lin(texture(uLamp[${i}],q).rgb)*uL[${i}]${n === "mini" ? "*uMini" : ""};`).join("\n")}
  vec3 s=lin(texture(uScreen,q).rgb); if(uLit>.002){ vec3 a=vec3(0); float b=1e-5; vec2 e=clamp(q,vec2(.002),vec2(.998))*vec2(.25,1./3.);
    for(int t=0;t<11;t++){ vec3 l=pow(texture(uPatch,e+vec2(float(t%4)*.25,float(t/4)/3.)).rgb,vec3(2.2)); a+=l.r*uC[t*3]+l.g*uC[t*3+1]; b+=l.r+l.g; if(t<10){ a+=l.b*uC[t*3+2]; b+=l.b; } }
    vec3 w=a/b; float m=2.*uMirror-q.y; vec2 p=(vec2(q.x,m)-uTv.xy)/(uTv.zw-uTv.xy); vec2 in2=smoothstep(vec2(-.01),vec2(.015),p)*smoothstep(vec2(1.01),vec2(.985),p);
    float k=in2.x*in2.y*smoothstep(.12,.7,dot(s,vec3(.33)))*step(uMirror,q.y); w=mix(w,texture(uPic,clamp(p,0.,1.)).rgb*1.15,k*.92); c+=s*w*uLit*mix(1.,.8,smoothstep(uMirror-.01,uMirror+.05,q.y)); }
  vec2 p=(u-uTv.xy)/(uTv.zw-uTv.xy); vec2 rb=abs(p-.5)*vec2(16.,9.)-vec2(8.,4.5)+.45; if(length(max(rb,0.))+min(max(rb.x,rb.y),0.)<.43) c=texture(uPic,p).rgb*uLit*.9;
  vec2 d=max(-u,u-1.); c*=1.-smoothstep(0.,.12,max(d.x,d.y)); o=vec4(c,1); }`;
const FINISH = `${HEAD}
uniform sampler2D uAll; uniform float uT, uRain, uHome, uDpr, uSteam, uLines; uniform vec4 uTv, uDrain, uHole; uniform vec2 uEyes; uniform vec3 uDrop[6]; uniform float uGround;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*n2(p); p=p*2.03+7.1; w*=.5; } return a; }
vec3 L(vec2 u,float l){ vec2 p=(u*uRect.zw+uRect.xy)/uRes; return textureLod(uAll,vec2(p.x,1.-p.y),l).rgb; }
vec3 soft(vec2 u,float l){ vec2 e=exp2(l)*.55/uRect.zw; return (L(u+e,l)+L(u-e,l)+L(u+vec2(e.x,-e.y),l)+L(u+vec2(-e.x,e.y),l))*.25; }
vec2 ring(vec2 d,float a,float r,float w){ float l=length(d); return l<1e-3?vec2(0):d/l*sin((l-r)*w)*exp(-pow((l-r)*w*.42,2.))*a; }
void main(){ vec2 u=at(), s=u; float hl=0.;
  if(u.y>uGround){ float z=MID+VH*.5-u.y*VH, t=(CZ-G)/(CZ-z); vec2 w=vec2((u.x-.5)*VW*t,D*(t-1.)), g=vec2(0);
    if(uRain>.01) for(int k=0;k<3;k++){ float c=.62+float(k)*.23; vec2 q=w/c+float(k)*17.3, i=floor(q), f=fract(q); float a=h2(i+float(k)*9.), sp=.75+a*.6, tt=uT*sp+a*9., n=floor(tt), p=fract(tt); if(h2(i+n*3.7)<uRain*.8){ vec2 o2=vec2(h2(i+n),h2(i+n+5.3))*.5+.25; g+=ring((f-o2)*c,(1.-p)*(1.-p)*.9,p*.36*c,46.); } }
    for(int k=0;k<6;k++){ float p=uT-uDrop[k].z; if(p>0.&&p<2.4) g+=ring(w-uDrop[k].xy,(1.-p/2.4)*2.4,p*1.5,15.); }
    g.x+=.10*sin(w.y*5.+uT*1.6+sin(w.x*1.7)); s+=g*vec2(.0026,.0052)/max(.8,t); hl=clamp(-g.y*.5+g.x*.2,0.,1.); }
  float px=log2(max(1.,uRect.w/1080.)); vec3 c=L(s,0.); c+=hl*soft(s+vec2(0,-.03),4.+px)*.9;
  c+=soft(s,2.+px)*.05+soft(s,4.+px)*.085+soft(s,5.6+px)*.10+soft(s,7.+px)*.09;
  // Somebody in the cardboard box: two eyes in the hole one carries it by, now and then.
  if(uEyes.x>.01){ vec2 q=(u-uHole.xy)/(uHole.zw-uHole.xy); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) for(int s=-1;s<2;s+=2){ vec2 d=vec2((q.x-.5-uEyes.y*.06)*2.73-float(s)*.44,q.y-.5); float e=smoothstep(1.12,.86,length(d/vec2(.27,.34*uEyes.x))); c+=vec3(1.,.66,.10)*e*(1.-.96*smoothstep(.07,.04,abs(d.x-uEyes.y*.10)))*1.1; } }
  // Steam out of the drain, in the colours round it.
  vec2 st=vec2((u.x-(uDrain.x+uDrain.z)*.5)/(uDrain.z-uDrain.x),(uDrain.y-u.y)/.34); if(st.y>-.02&&st.y<1.){ float w=.34+st.y*.85, x=st.x+.18*sin(st.y*5.-uT*.8)*st.y-.12*st.y; float d=fbm(vec2(x*3.1,st.y*3.4-uT*.55))*fbm(vec2(x*5.3+9.,st.y*5.-uT*.9)); d=smoothstep(.10,.42,d)*smoothstep(w,0.,abs(x))*smoothstep(-.02,.07,st.y)*pow(1.-st.y,1.4); c+=d*uSteam*(soft(u,6.+px)*1.5+soft(u+vec2(.1,-.1),7.+px)*.8+vec3(.012,.014,.03)); }
  // Rain, near and far, lit by whatever it falls past.
  if(uRain>.01) for(int k=0;k<3;k++){ float f=float(k), n=mix(230.,105.,f*.5); vec2 q=vec2(u.x*n*1.78+u.y*(3.+f)+f*31.,u.y); float i=floor(q.x), a=h1(i+f*77.), sp=1.5+f*.75+a*.6, y=fract(q.y*(.75-f*.14)-uT*sp+a*7.), ln=.10+.13*a; if(h1(i*3.1+f*5.+floor(q.y*(.75-f*.14)-uT*sp+a*7.))<uRain*.46){ float v=smoothstep(1.-ln,1.,y)*smoothstep(1.,.985,y)*smoothstep(.5,.10,abs(fract(q.x)-.5)*4.6); c+=v*(.20+f*.13)*(soft(u,5.+px)*1.5+vec3(.05,.055,.10)); } }
  c*=1.12; c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c*=1.-.11*uLines*step(.5,fract(gl_FragCoord.y/3./uDpr)); c+=(h2(gl_FragCoord.xy+fract(uT)*91.)-.5)*.022; c*=1.-.32*pow(length((u-vec2(.5,.45))*vec2(1.05,.8)),2.6);
  float m=mix(1.,smoothstep(0.,.07,u.x)*smoothstep(1.,.8,u.y),uHome); o=vec4(c*m,m); }`;
function makeLight(canvas, art) {
  const g = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }); g.getExtension("EXT_color_buffer_float"); g.getExtension("OES_texture_float_linear");
  const prog = (fs) => { const p = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, "#version 300 es\nout vec2 vP; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; vP=p; gl_Position=vec4(p*2.-1.,0,1); }"], [g.FRAGMENT_SHADER, fs]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; return { p, u: (n) => u[n] ??= g.getUniformLocation(p, n) }; };
  const add = prog(ADD), fin = prog(FINISH), tex = (src, mip) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); if (src) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); if (mip && src) g.generateMipmap(g.TEXTURE_2D); return t; };
  const T = Object.fromEntries(Object.entries(art).map(([k, im]) => [k, tex(im, k !== "patches")])), pic = tex(null), all = tex(null, true), fb = g.createFramebuffer(); let W = 0, H = 0;
  const bind = (P, n, unit, t) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(P.u(n), unit); };
  return { draw(s) {
    const w = canvas.width, h = canvas.height; if (w !== W || h !== H) { W = w; H = h; g.bindTexture(g.TEXTURE_2D, all); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, W, H, 0, g.RGBA, g.HALF_FLOAT, null); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, all, 0); }
    g.viewport(0, 0, W, H); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, pic); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, s.pic);
    const both = (P) => { g.useProgram(P.p); g.uniform4fv(P.u("uRect"), s.rect); g.uniform2f(P.u("uRes"), W, H); g.uniform4fv(P.u("uTv"), s.tv); };
    both(add); g.bindFramebuffer(g.FRAMEBUFFER, fb); LAMPS.forEach((n, i) => bind(add, `uLamp[${i}]`, i, T[n])); bind(add, "uScreen", 13, T.screen); bind(add, "uPatch", 14, T.patches); g.uniform1i(add.u("uPic"), 15); g.uniform1fv(add.u("uL"), LAMPS.map((n) => s.level[n])); g.uniform1f(add.u("uLit"), s.lit); g.uniform3fv(add.u("uC"), s.colors); g.uniform3fv(add.u("uMini"), s.mini); g.uniform1f(add.u("uMirror"), s.mirror); g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null); both(fin); bind(fin, "uAll", 0, all); g.generateMipmap(g.TEXTURE_2D); g.uniform1f(fin.u("uT"), s.t % 1000); g.uniform1f(fin.u("uRain"), s.rain); g.uniform1f(fin.u("uHome"), s.home); g.uniform1f(fin.u("uDpr"), s.dpr); g.uniform1f(fin.u("uSteam"), s.steam); g.uniform1f(fin.u("uLines"), s.lines); g.uniform4fv(fin.u("uDrain"), s.drain); g.uniform4fv(fin.u("uHole"), s.hole); g.uniform2fv(fin.u("uEyes"), s.eyes); g.uniform1f(fin.u("uGround"), s.ground); g.uniform3fv(fin.u("uDrop"), s.drops); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); } };
}
