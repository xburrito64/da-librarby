/* The picture palace's light, added up on the graphics card (see build/palace.py): one picture per lamp, the screen's light in 8 x 4 patches.
 * Then what moves: heads that sway, curtains that shiver, the usher's torch, dust in the air, a glow round everything bright. */
const LAMPS=["room","house","foot","corn","torch","ghost"];
const SHEAD=`#version 300 es
precision highp float; uniform vec4 uRect,uTv; uniform vec2 uRes; in vec2 vP; out vec4 o; const float R=4.;
vec2 at(){ return (vec2(vP.x,1.-vP.y)*uRes-uRect.xy)/uRect.zw; }`;
const SADD=`${SHEAD}
uniform sampler2D uLamp[6],uScreen,uPatch,uPic; uniform float uL[6],uLit,uT,uSw[7],uTug[3]; uniform vec3 uC[32],uHead[7],uAim,uDraft; uniform vec2 uTorch; uniform float uSide;
vec3 lin(vec3 c){ return pow(c,vec3(2.2))*R; }
void main(){ vec2 u=at(), q=u;
  for(int i=0;i<7;i++){ vec2 d=(u-uHead[i].xy)*vec2(1.,.5625)/uHead[i].z; float m=smoothstep(2.5,1.5,length(d-vec2(0,-.3)))*smoothstep(.75,.0,d.y); q.x-=uSw[i]*m*(1.1-d.y)*uHead[i].z; q.y+=abs(uSw[i])*m*.10*uHead[i].z; }
  float cu=smoothstep(.02,.35,u.y)*step(u.y,.695); q.x+=sin(u.y*26.-uT*6.)*.0022*cu*(uTug[0]*smoothstep(.132,.15,u.x)*smoothstep(.203,.19,u.x)+uTug[1]*smoothstep(.797,.81,u.x)*smoothstep(.868,.85,u.x)); q.y+=sin(u.x*70.-uT*7.)*.0022*uTug[2]*smoothstep(.082,.05,u.y);
  q=clamp(q,.001,.999); vec3 h=lin(texture(uLamp[1],q).rgb); float sp=0.,be=0.; if(uAim.z>.003){ vec2 k=vec2(1.,.5625), e=(u-uAim.xy)*k; float l=length(e); sp=(smoothstep(.085,.045,l)*.75+smoothstep(.15,.0,l)*.3)*uAim.z; vec2 a=(uAim.xy-uTorch)*k, p=(u-uTorch)*k; float t=dot(p,a)/max(dot(a,a),1e-5), w=mix(.006,.066,t); be=exp(-pow(abs(p.x*a.y-p.y*a.x)/max(length(a),1e-4)/w,2.)*2.)*smoothstep(0.,.05,t)*smoothstep(1.05,.55,t)*(1.-t*.55)*uAim.z; }
  vec3 c=lin(texture(uLamp[0],q).rgb)*(uL[0]+sp*1.5)+h*(uL[1]+sp*1.9)+vec3(1.,.74,.42)*be*.055;
${[2, 3, 4, 5].map((i) => `  if(uL[${i}]>.002) c+=lin(texture(uLamp[${i}],q).rgb)*uL[${i}];`).join("\n")}
  if(uLit>.002){ vec3 a=vec3(0); float b=1e-5; vec2 e=clamp(q,vec2(.002),vec2(.998))*vec2(.25,1./3.); for(int t=0;t<11;t++){ vec3 l=pow(texture(uPatch,e+vec2(float(t%4)*.25,float(t/4)/3.)).rgb,vec3(2.2)); a+=l.r*uC[t*3]+l.g*uC[t*3+1]; b+=l.r+l.g; if(t<10){ a+=l.b*uC[t*3+2]; b+=l.b; } } c+=lin(texture(uScreen,q).rgb)*a/b*uLit*1.7; }
  vec2 p=(u-uTv.xy)/(uTv.zw-uTv.xy); if(p.x>.004&&p.y>.006&&p.x<.996&&p.y<.994) c=texture(uPic,p).rgb*.8;
  float ex=max(-u.x,u.x-1.), sd=step(.5,u.x), hem=ex+.010-(1.-uSide)*.26+.004*sin(u.y*7.+sd*2.)+.002*sin(u.y*19.);
  c*=1.-smoothstep(0.,.012,ex);
  if(uSide>.002){ c*=1.-.75*smoothstep(-.028,.0,hem); if(hem>0.){ float ph=hem*190.+.7*sin(u.y*4.+sd)+.35*sin(hem*61.+u.y*2.), f=clamp(.5+.5*sin(ph),.001,1.), near=exp(-hem*7.); int row=u.y<.4?8:16; vec3 side=uC[row+int(sd)*7]*uLit;
    vec3 v=vec3(.23,.006,.016)*(.10+.90*f*f)*(.10+uL[1]*(.25+1.1*exp(-abs(u.y-.13)*4.))*near+uL[2]*.10*near*u.y)+vec3(.16,.02,.03)*side*f*f*.35*near+vec3(.10,.012,.02)*pow(f,9.)*(.10+uL[1]*near*.8); c=v*smoothstep(0.,.006,hem)*(1.-.7*smoothstep(.0,.22,hem)); } }
  float dy=max(-u.y,u.y-1.); c*=1.-smoothstep(0.,.10,dy); o=vec4(c,1); }`;
const SFIN=`${SHEAD}
uniform sampler2D uAll; uniform float uT,uHome,uFlash; uniform vec3 uAvg; uniform vec2 uTorch;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 L(vec2 u,float l){ vec2 p=(u*uRect.zw+uRect.xy)/uRes; return textureLod(uAll,vec2(p.x,1.-p.y),l).rgb; }
vec3 soft(vec2 u,float l){ vec2 e=exp2(l)*.55/uRect.zw; return (L(u+e,l)+L(u-e,l)+L(u+vec2(e.x,-e.y),l)+L(u+vec2(-e.x,e.y),l))*.25; }
void main(){ vec2 u=at(); float px=log2(max(1.,uRect.w/1080.)); vec3 c=L(u,0.); c+=soft(u,2.+px)*.035+soft(u,4.+px)*.06+soft(u,5.6+px)*.08+soft(u,7.+px)*.075;
  for(int k=0;k<3;k++){ float f=float(k), n=15.-f*4.; vec2 g=vec2(u.x*1.78,u.y)*n+vec2(uT*(.10+f*.05)+f*9.,sin(uT*.23+f*2.)*.5-uT*.05); vec2 i=floor(g), q=fract(g)-.5; float a=h2(i+f*31.); vec2 w=vec2(sin(uT*.5+a*40.),cos(uT*.4+a*70.))*.28; float s=smoothstep(.030+f*.014,0.,length(q-w))*step(.62,a)*(.5+.5*sin(uT*1.1+a*50.)); c+=s*(soft(u,6.+px)*.9+uAvg*.05*smoothstep(.55,.0,abs(u.x-.5))); }
  if(uFlash>.003){ vec2 e=(u-uTorch)*vec2(1.78,1.); float l=length(e); c+=vec3(1.,.82,.52)*uFlash*(.9*exp(-l*22.)+.35*exp(-l*5.)+.5*exp(-abs(e.y)*90.)*exp(-abs(e.x)*5.)); }
  c*=1.1; c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(h2(gl_FragCoord.xy+fract(uT)*91.)-.5)*.018; c*=1.-.34*pow(length((u-vec2(.5,.45))*vec2(1.05,.8)),2.6);
  float m=mix(1.,smoothstep(0.,.10,u.x)*smoothstep(1.,.86,u.y),uHome); o=vec4(c*m,m); }`;
function makeStage(cv,art){const g=cv.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:"high-performance"});g.getExtension("EXT_color_buffer_float");g.getExtension("OES_texture_float_linear");
  const prog=(fs)=>{const p=g.createProgram();for(const[k,s]of[[g.VERTEX_SHADER,"#version 300 es\nout vec2 vP; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; vP=p; gl_Position=vec4(p*2.-1.,0,1); }"],[g.FRAGMENT_SHADER,fs]]){const h=g.createShader(k);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(h));g.attachShader(p,h)}g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw new Error(g.getProgramInfoLog(p));const u={};return{p,u:(n)=>u[n]??=g.getUniformLocation(p,n)}};
  const tex=(src,mip)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);if(src)g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);for(const[k,v]of[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR]])g.texParameteri(g.TEXTURE_2D,k,v);if(mip&&src)g.generateMipmap(g.TEXTURE_2D);return t};
  const add=prog(SADD),fin=prog(SFIN),T=Object.fromEntries([...LAMPS,"screen","patches"].map(k=>[k,tex(art[k],k!=="patches")])),pc2=tex(null),all=tex(null,true),fb=g.createFramebuffer();let W=0,H=0;const bind=(P,n,i,t)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t);g.uniform1i(P.u(n),i)};
  return(s)=>{const w=cv.width,h=cv.height;if(w!==W||h!==H){W=w;H=h;g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,all);g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,W,H,0,g.RGBA,g.HALF_FLOAT,null);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,all,0)}g.viewport(0,0,W,H);g.activeTexture(g.TEXTURE8);g.bindTexture(g.TEXTURE_2D,pc2);g.texImage2D(g.TEXTURE_2D,0,g.SRGB8_ALPHA8,g.RGBA,g.UNSIGNED_BYTE,s.pic);
    const both=(P)=>{g.useProgram(P.p);g.uniform4fv(P.u("uRect"),s.rect);g.uniform2f(P.u("uRes"),W,H);g.uniform4fv(P.u("uTv"),s.tv);g.uniform1f(P.u("uT"),s.t);g.uniform2fv(P.u("uTorch"),s.torch)};
    both(add);g.bindFramebuffer(g.FRAMEBUFFER,fb);LAMPS.forEach((n,i)=>bind(add,`uLamp[${i}]`,i,T[n]));bind(add,"uScreen",6,T.screen);bind(add,"uPatch",7,T.patches);g.uniform1i(add.u("uPic"),8);g.uniform1fv(add.u("uL"),LAMPS.map(n=>s.level[n]));g.uniform1f(add.u("uLit"),s.lit);g.uniform3fv(add.u("uC"),s.colors);g.uniform3fv(add.u("uHead"),s.heads);g.uniform1fv(add.u("uSw"),s.sway);g.uniform1fv(add.u("uTug"),s.tug);g.uniform3fv(add.u("uAim"),s.aim);g.uniform1f(add.u("uSide"),s.side);g.drawArrays(g.TRIANGLES,0,3);
    g.bindFramebuffer(g.FRAMEBUFFER,null);both(fin);bind(fin,"uAll",0,all);g.generateMipmap(g.TEXTURE_2D);g.uniform1f(fin.u("uHome"),s.home);g.uniform1f(fin.u("uFlash"),s.flash);g.uniform3fv(fin.u("uAvg"),s.avg);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.TRIANGLES,0,3)}}
