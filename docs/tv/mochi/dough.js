/* The bunny's graphics: everybody was modelled and lit in Blender (docs/tv/build/bunny.py), one picture per kind of light. Here the lights are
 * added up (the picture's own light in the colours of what's on), and every part is a soft sheet that can be turned, squashed and pulled.
 * Places are in picture units: 16 x 9 round the middle, y up. */
const makeDough=(cv,art,info)=>{const g=cv.getContext("webgl2",{alpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:"high-performance"});g.getExtension("EXT_color_buffer_float");g.getExtension("OES_texture_float_linear");
const HEAD=`#version 300 es
precision highp float;precision highp int;`,TVB=`const vec2 TC=vec2(0.,-.056),TH=vec2(4.58,2.576);float off(vec2 p){vec2 q=abs(p-TC)-TH+.45;return length(max(q,0.))+min(max(q.x,q.y),0.)-.45;}`;
const VS=`${HEAD}
uniform vec4 uC,uRect,uA,uBend,uGrab,uPoke;uniform vec2 uWin,uT,uEye,uPull,uDz;uniform vec3 uZ;uniform float uSoft,uHop,uGrid;uniform sampler2D uDeep;out vec2 vT,vP;out float vD;${TVB}
void main(){int n=int(uGrid);int q=gl_VertexID/6,k=gl_VertexID%6;vec2 c=vec2(q%n,q/n)+vec2(k==1||k==2||k==4?1:0,k==2||k==4||k==5?1:0);vec2 a=c/float(n);vec2 p=mix(uC.xy,uC.zw,a);vT=vec2(a.x,1.-a.y);vP=p;vD=0.;
 float z=uZ.x;if(uZ.y>.5)z=mix(uDz.x,uDz.y,textureLod(uDeep,vT,0.).r);
 if(uBend.z!=0.){vec2 d=p-uBend.xy;float w=smoothstep(.15,1.,length(d)/uBend.w)*uBend.z,s=sin(w),e=cos(w);p=uBend.xy+vec2(e*d.x-s*d.y,s*d.x+e*d.y);z=mix(.2,uZ.x,smoothstep(.0,.4,length(d)/uBend.w));}
 p=vec2(uA.x*p.x+uA.z*p.y,uA.y*p.x+uA.w*p.y)+uT;
 float free=uSoft>1.5?1.:smoothstep(.0,.85,off(p));if(uSoft>.5&&uSoft<1.5){float h=clamp((p.y+4.)/8.,0.,1.);p.y+=uHop*h*free;p.x+=sign(p.x)*uHop*-.35*smoothstep(3.,6.,abs(p.x))*free;}
 if(uSoft>.5){vec2 d=p-uGrab.xy;float f=exp(-dot(d,d)/(uGrab.z*uGrab.z))*free;vec2 e=p-uPoke.xy;float r=uPoke.z,h=exp(-dot(e,e)/(r*r))*free;vD=uPoke.w*h*(dot(e,vec2(-.55,.8))/r*1.5-.38);p+=uPull*f-e*h*uPoke.w*.34;}
 float kk=(20.-z)/20.;p+=uEye*(1.-1./kk);
 vec2 s=vec2(uRect.x+(p.x+8.)/16.*uRect.z,uRect.y+(4.5-p.y)/9.*uRect.w)/uWin;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);}`;
const FS=`${HEAD}
in vec2 vT,vP;in float vD;out vec4 o;uniform sampler2D uS,uShade,uCol;uniform vec4 uTile,uTint;uniform vec3 uL[5],uAvg;uniform vec3 uFr;uniform vec4 uDark;uniform float uKind,uTime,uSeed,uSolid;${TVB}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 tile(sampler2D s,vec2 cr,float t,vec2 u){return texture(s,(vec2(mod(t,cr.x),floor(t/cr.x))+u)/cr).rgb;}
void main(){vec2 u=clamp(vT,.004,.996);
 if(uKind<.5){vec3 c=vec3(0.),tv=vec3(0.);{vec2 q=clamp((vP-TC)/TH*.5+.5,vec2(.07,.13),vec2(.93,.87));q.y=1.-q.y;float d=max(off(vP),0.);tv=mix(texture(uCol,q).rgb,uAvg,1.-exp(-d*.55));}
  float al=0.;for(int f=0;f<2;f++){float w=f==0?1.-uFr.z:uFr.z;if(w<.003)continue;float b=(f==0?uFr.x:uFr.y)*6.;float a=uSolid>.5?1.:tile(uS,uTile.xy,b+5.,u).r;vec3 s=vec3(0.);
   for(int i=0;i<5;i++){vec3 k=uL[i]*(i==3?tv:vec3(1.));if(max(k.r,max(k.g,k.b))<.002)continue;vec3 l=pow(tile(uS,uTile.xy,b+float(i),u),vec3(2.2))*2.5*k;if(uTile.z>.5){float sw=uTile.z<1.5?(vP.x<0.?uDark.z:uDark.w):(vP.y>-.55?(vP.x<0.?uDark.x:uDark.y):(vP.x<0.?uDark.z:uDark.w));l*=mix(vec3(1.),tile(uShade,vec2(5.,1.),float(i),clamp(vT,.01,.99))*1.5,sw);}s+=l;}
   c+=s*a*w;al+=a*w;}
  c*=1.+vD;o=vec4(c*uTint.rgb,al)*uTint.a;return;}
 vec2 p=vT*2.-1.;
 if(uKind<1.5){float a=smoothstep(1.,.0,length(p));o=vec4(0.,0.,0.,a*a*uTint.a);return;} // a soft shadow
 if(uKind<2.5){float y=p.y*.5+.5,w=.80*pow(max(0.,y*(1.-y)*4.),.6)*(.55+.45*y);float n=.12*smoothstep(.30,.0,abs(p.x))*smoothstep(.75,1.,y);float a=smoothstep(.0,.10,w-abs(p.x)-n*3.*step(.86,y));vec3 c=uTint.rgb*(.72+.36*smoothstep(-.6,.6,p.x*.7-p.y*.4)+.10*smoothstep(.12,.0,abs(p.x)));a*=uTint.a;o=vec4(c*a,a);return;} // a petal
 if(uKind<3.5){float r=length(p);o=vec4(uTint.rgb*(exp(-r*r*26.)*1.4+exp(-r*r*5.)*.34)*smoothstep(1.,.7,r)*uTint.a,0.);return;} // a glow
 {float y=1.-vT.y;vec2 q=vec2(p.x+.34*sin(y*5.-uTime*.9+uSeed)*y,y);float d=n2(vec2(q.x*1.7+uSeed,q.y*2.6-uTime*.55))*.6+n2(vec2(q.x*3.7,q.y*5.-uTime*.9))*.4;d=smoothstep(.36,.78,d)*smoothstep(.62+y*.3,.0,abs(q.x))*smoothstep(0.,.16,y)*pow(1.-y,1.3);o=vec4(uTint.rgb,1.)*d*uTint.a;}} // steam`;
const QV=`${HEAD}
out vec2 vP;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;vP=p;gl_Position=vec4(p*2.-1.,0,1);}`,FF=`${HEAD}
in vec2 vP;out vec4 o;uniform sampler2D uAll;uniform vec4 uRect;uniform vec2 uWin;uniform float uGlow,uT,uExp;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 soft(float l){vec2 e=exp2(l)*.6/vec2(textureSize(uAll,0));return(textureLod(uAll,vP+e,l).rgb+textureLod(uAll,vP-e,l).rgb+textureLod(uAll,vP+vec2(e.x,-e.y),l).rgb+textureLod(uAll,vP+vec2(-e.x,e.y),l).rgb)*.25;}
void main(){vec2 u=(vec2(vP.x,1.-vP.y)*uWin-uRect.xy)/uRect.zw;float px=log2(max(1.,uRect.w/1080.)*float(textureSize(uAll,0).y)/uWin.y);vec3 c=textureLod(uAll,vP,0.).rgb;vec3 b=soft(2.+px)*.3+soft(4.+px)*.35+soft(5.6+px)*.35;c=mix(c,b,.05+.09*uGlow);c+=max(b-.75,0.)*.35*uGlow;
 c*=uExp;vec2 v=u-.5;c*=1.-.20*smoothstep(.35,.95,length(v*vec2(1.,.95)));
 float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;float m=max(c.r,max(c.g,c.b));if(m>.70){float d=.30,n=1.-d*d/(m+d-.70);c*=n/m;float q=1.-1./(.12*(m-n)+1.);c=mix(c,vec3(n),q);}
 c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(h2(gl_FragCoord.xy+fract(uT)*91.)-.5)*.012;o=vec4(c,1.);}`;
const prog=(v,f)=>{const p=g.createProgram();for(const[k,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const h=g.createShader(k);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(h));g.attachShader(p,h)}g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw new Error(g.getProgramInfoLog(p));const u={};for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){const n=g.getActiveUniform(p,i).name;u[n.replace("[0]","")]=g.getUniformLocation(p,n)}return{p,u}};
const P=prog(VS,FS),Q=prog(QV,FF),tex=(im,mip)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);if(im)g.texImage2D(g.TEXTURE_2D,0,g.RGB8,g.RGB,g.UNSIGNED_BYTE,im);for(const[k,v]of[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR]])g.texParameteri(g.TEXTURE_2D,k,v);if(mip&&im){g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAX_LOD,3);g.generateMipmap(g.TEXTURE_2D)}return t};
const T=Object.fromEntries(Object.entries(art).map(([k,im])=>[k,tex(im,!/deep|shade/.test(k))])),col=tex(null),all=tex(null,true),fb=g.createFramebuffer(),va=g.createVertexArray();let W=0,H=0;g.bindVertexArray(va);
const bind=(u,i,t)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t);g.uniform1i(u,i)},ID=[1,0,0,1,0,0];let U=P.u;
return{info,begin(s){const w=cv.width,h=cv.height;if(w!==W||h!==H){W=w;H=h;g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,all);g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,W,H,0,g.RGBA,g.HALF_FLOAT,null);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,all,0)}
    g.bindVertexArray(va);g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,col);g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,8,4,0,g.RGBA,g.FLOAT,s.colors);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.viewport(0,0,W,H);g.clearColor(...s.back,1);g.clear(g.COLOR_BUFFER_BIT);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
    g.useProgram(P.p);g.uniform2fv(U.uWin,s.win);g.uniform4fv(U.uRect,s.rect);g.uniform2fv(U.uEye,s.eye);g.uniform3fv(U.uL,s.light);g.uniform3fv(U.uAvg,s.avg);g.uniform4fv(U.uDark,s.dark);g.uniform1f(U.uTime,s.t);g.uniform1f(U.uHop,s.hop);g.uniform4fv(U.uPoke,s.poke);g.uniform1i(U.uCol,3)},
  /* one part: which sheet, where (crop), and what's being done to it */
  part(n,o={}){const m=info.sheet[n],c=o.crop??info.crop[n],d=o.deep;g.uniform1f(U.uKind,0);bind(U.uS,0,T[n]);bind(U.uDeep,1,T[d??"body-deep"]);bind(U.uShade,2,T[o.shade??"body-shade"]);g.uniform4f(U.uTile,m[0],m[1],o.shade?(n==="plate"?1:2):0,0);g.uniform1f(U.uSolid,o.solid?1:0);g.uniform3f(U.uFr,...(o.fr??[0,0,0]));g.uniform4f(U.uC,...c);const a=o.at??ID;g.uniform4f(U.uA,a[0],a[1],a[2],a[3]);g.uniform2f(U.uT,a[4],a[5]);g.uniform4f(U.uBend,...(o.bend??[0,0,0,1]));g.uniform3f(U.uZ,o.z??0,d?1:0,0);if(d)g.uniform2fv(U.uDz,info[d]);g.uniform1f(U.uSoft,o.soft??0);const k=o.grab;g.uniform4f(U.uGrab,...(k?.at??[0,0,1]),0);g.uniform2f(U.uPull,...(k?.by??[0,0]));if(o.poke)g.uniform4fv(U.uPoke,o.poke);const N=o.n??24;g.uniform1f(U.uGrid,N);g.uniform4f(U.uTint,...(o.tint??[1,1,1]),o.a??1);g.drawArrays(g.TRIANGLES,0,N*N*6)},
  /* only inside the frame's opening */
  inside(b,s){if(!b)return g.disable(g.SCISSOR_TEST);const k=cv.width/s.win[0],X=v=>(s.rect[0]+(v+8)/16*s.rect[2])*k,Y=v=>H-(s.rect[1]+(4.5-v)/9*s.rect[3])*k,x=X(-4.75),y=Y(-2.8);g.enable(g.SCISSOR_TEST);g.scissor(Math.round(x),Math.round(y),Math.round(X(4.75)-x),Math.round(Y(2.7)-y))},
  /* a soft shadow (1), a petal (2), a glow (3) or steam (4) */
  puff(kind,x,y,w,h,c,a,z=0,rot=0,seed=0){g.uniform1f(U.uKind,kind);g.uniform4f(U.uC,-w,-h,w,h);const s=Math.sin(rot),e=Math.cos(rot);g.uniform4f(U.uA,e,s,-s,e);g.uniform2f(U.uT,x,y);g.uniform4f(U.uBend,0,0,0,1);g.uniform3f(U.uZ,z,0,0);g.uniform1f(U.uSoft,0);g.uniform1f(U.uGrid,1);g.uniform4f(U.uTint,...c,a);g.uniform1f(U.uSeed,seed);g.drawArrays(g.TRIANGLES,0,6)},
  end(s){g.disable(g.BLEND);g.bindFramebuffer(g.FRAMEBUFFER,null);g.useProgram(Q.p);bind(Q.u.uAll,0,all);g.generateMipmap(g.TEXTURE_2D);g.uniform2fv(Q.u.uWin,s.win);g.uniform4fv(Q.u.uRect,s.rect);g.uniform1f(Q.u.uGlow,s.glow);g.uniform1f(Q.u.uT,s.t%100);g.uniform1f(Q.u.uExp,s.exp);g.drawArrays(g.TRIANGLES,0,3)}}};
