/* Affichage : transforme les instantanés du moteur en scène fluide (interpolation, projectiles, particules). */
(function () {
'use strict';
const T = THREE, M = { shared: Fig.shared }, G = GameCore, hyp = G.hyp, clamp = G.clamp, lin = World.lin;
const COLORS = ['#e2453c', '#3b82e6', '#36a852', '#f2b31c', '#9a5be0', '#f07c26', '#1fb5b0', '#e65aa6'];
const CNAMES = ['Rouge', 'Bleu', 'Vert', 'Or', 'Violet', 'Orange', 'Turquoise', 'Rose'];
const LC = COLORS.map(lin), SUN = new T.Vector3(-46, 58, -22), SUN0 = SUN.clone(), SUN1 = new T.Vector3(-70, 27, -30);
const WM = Fig.mI(), dm = new T.Object3D(), mz = new T.Matrix4().makeScale(0, 0, 0), va = new T.Vector3(), vb = new T.Vector3(), qa = new T.Quaternion();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angD = (a, b) => { let d = b - a; d -= 6.283185 * Math.round(d / 6.283185); return d; };

const PY = [2.3, 2.6, 2.6, 2.9, 2.6, 2.3, 2, 2, 2.1, 2.2], KS = 1.36, KH = [12.6, 10.8, 11.2, 14.6, 12.4, 12, 12.2, 13, 12.6, 12.4], ROWS = 288;
/* vie des bases : [nature, x, y, z, cadence] dans le repère de la maquette, l'avant vers +z */
const LIFE = [
  [['f', 4.35, 3.7, -2.3, 3], ['f', -4.35, 3.7, -2.3, 3], ['f', 3.2, .7, 3, 2]],
  [['f', 4.75, 3.2, -3.3, 2], ['f', -4.75, 3.2, -3.3, 2], ['f', 4.75, 3.2, 3.1, 2], ['f', -4.75, 3.2, 3.1, 2], ['f', 1.5, 1, 6.2, 2], ['f', -1.5, 1, 6.2, 2]],
  [], [],
  [['p', 7.1, 2.4, 2.4, 1], ['p', -7.2, 2.4, 2, 1], ['p', 3.8, 2.4, 7, 1], ['p', -3.9, 2.4, 6.9, 1], ['p', 4.2, 2.2, 2.6, .8], ['p', -4.2, 2.2, 2.6, .8]],
  [['s', 3.4, 4.6, .35, .7], ['s', -3.4, 4.6, .35, .7]],
  [['d', -2, 6.3, .55, 3.2], ['d', 2.25, 5.8, .45, 3.2], ['d', -1.75, 7, -2.9, 3.2], ['d', 1.9, 6.4, -2.9, 3.2]],
  [], [['b', 0, 8.8, -.9, 5]], [['v', 0, 5.1, -.8, 7]]
];
const share = g => { const G2 = new T.InstancedBufferGeometry(); G2.index = g.index; for (const k in g.attributes) G2.setAttribute(k, g.attributes[k]); G2.boundingSphere = g.boundingSphere; G2.boundingBox = g.boundingBox; return G2; };
const dynA = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(T.DynamicDrawUsage); return a; };
class Pool { // pièce rigide instanciée (bâtiments, projectiles)
  constructor(scene, geo, mat, max, cast = true) { const g = this.geo = new T.BufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.boundingBox = geo.boundingBox; g.setAttribute('iC', this.c = dynA(max, 4)); this.m = new T.InstancedMesh(g, mat, max); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.castShadow = cast; this.m.receiveShadow = true; this.m.frustumCulled = false; this.max = max; this.n = 0; scene.add(this.m); }
  put(mat, c, fl = 0) { if (this.n >= this.max) return; const i = this.n++; this.m.setMatrixAt(i, mat); this.c.setXYZW(i, c.r, c.g, c.b, fl); }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = this.c.needsUpdate = true; this.n = 0; }
}
class Troop { // modèle articulé : chaque instance lit sa ligne d'os
  constructor(scene, geo, mat, dep, max) { const g = this.g = share(geo); g.setAttribute('iC', this.c = dynA(max, 4)); g.setAttribute('iR', this.r = dynA(max, 1)); const m = this.m = new T.Mesh(g, mat); m.customDepthMaterial = dep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.max = max; this.n = 0; scene.add(m); }
  put(row, c, fl) { if (this.n >= this.max) return; const i = this.n++; this.c.setXYZW(i, c.r, c.g, c.b, fl); this.r.setX(i, row); }
  flush() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; if (this.n) this.c.needsUpdate = this.r.needsUpdate = true; this.n = 0; }
}
/* rendu final : anticrénelage, halo lumineux, étalonnage */
class Post {
  constructor(r) { this.r = r; this.aa = 4; this.glow = true; this.sao = false; const S = this.s = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; S.add(this.q); const v = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, u, o = {}) => new T.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.down = mk('varying vec2 v;uniform sampler2D t;uniform vec2 p;uniform float k;void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec3 q=min(texture2D(t,v+vec2(float(i),float(j))*p).rgb,vec3(12.));if(k>0.){float l=max(q.r,max(q.g,q.b));q*=smoothstep(k,k*2.2,l);}c+=q*(i==0?2.:1.)*(j==0?2.:1.);}gl_FragColor=vec4(c/16.,1.);}', { t: { value: null }, p: { value: new T.Vector2() }, k: { value: 0 } });
    this.up = mk('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=texture2D(t,v+vec2(float(i),float(j))*p).rgb*(i==0?2.:1.)*(j==0?2.:1.);gl_FragColor=vec4(c/16.*.8,1.);}', { t: { value: null }, p: { value: new T.Vector2() } }, { blending: T.AdditiveBlending, transparent: true });
    // ombres de contact : occlusion calculée sur la profondeur
    this.ao = mk(`varying vec2 v;uniform sampler2D t;uniform vec2 p;uniform vec4 c;float lz(vec2 u){float d=texture2D(t,u).r;return c.x*c.y/(c.y-d*(c.y-c.x));}
      vec3 P(vec2 u){float z=lz(u);return vec3((u*2.-1.)*c.zw*z,z);}
      void main(){vec3 o=P(v);if(o.z>330.){gl_FragColor=vec4(1.);return;}vec3 r1=P(v+vec2(p.x,0.))-o,l1=o-P(v-vec2(p.x,0.)),u1=P(v+vec2(0.,p.y))-o,d1=o-P(v-vec2(0.,p.y));vec3 N=normalize(cross(abs(u1.z)<abs(d1.z)?u1:d1,abs(r1.z)<abs(l1.z)?r1:l1));
      float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.;for(int i=0;i<12;i++){float k=(float(i)+.6)/12.,a=a0+float(i)*2.4;vec2 q=vec2(cos(a),sin(a))*k*2.3/(o.z*c.zw)*.5;vec3 w=P(v+q)-o;float l=dot(w,w);s+=max(0.,dot(w,N)-.02-o.z*.0012)/(l+.12)*step(l,16.);}
      float a=clamp(1.-s*.17,0.,1.);gl_FragColor=vec4(mix(a,1.,smoothstep(170.,330.,o.z)));}`, { t: { value: null }, p: { value: new T.Vector2() }, c: { value: new T.Vector4() } });
    this.fin = mk(`varying vec2 v;uniform sampler2D t,b,o;uniform vec2 p;uniform float e,vig,g,ao,dk;vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
      void main(){vec4 c=texture2D(t,v);vec3 s=clamp(c.rgb,0.,24.);if(ao>0.){float k=texture2D(o,v+p*vec2(1.,.4)).r+texture2D(o,v+p*vec2(-.4,1.)).r+texture2D(o,v+p*vec2(-1.,-.4)).r+texture2D(o,v+p*vec2(.4,-1.)).r;k=mix(k*.25,1.,smoothstep(.9,2.,max(s.r,max(s.g,s.b))));s*=mix(vec3(1.),mix(vec3(.2,.22,.32),vec3(1.),k),ao);}
      vec3 x=s+max(texture2D(b,v).rgb,0.)*g;x=aces(x*e/.6);float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,1.06);x=mix(x*vec3(.95,1.,1.07),x*vec3(1.05,1.01,.94),smoothstep(.12,.7,l));x*=mix(vec3(1.),vec3(1.05,.96,1.03),dk);x=clamp(x,0.,1.);x=mix(x,x*x*(3.-2.*x),.16);vec2 q=v-.5;x*=1.-vig*dot(q,q)*.42;x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(.41666))-.055,step(.0031308,x));gl_FragColor=vec4(clamp(x,0.,1.),vig>0.?1.:clamp(c.a,0.,1.));}`, { t: { value: null }, b: { value: null }, e: { value: .82 }, vig: { value: 1 }, g: { value: .5 }, o: { value: null }, p: { value: new T.Vector2() }, ao: { value: 0 }, dk: { value: 0 } }); }
  size(w, h) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; for (const t of [this.rt, this.ro, ...(this.m || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }; this.rt = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.aa, depthTexture: this.sao ? new T.DepthTexture(w, h, T.UnsignedIntType) : null }); this.ro = this.sao ? new T.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }) : null; this.m = []; for (let i = 1; i < 6; i++) this.m.push(new T.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o)); }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.s, this.cam); }
  render(scene, cam, vig = 1) { const r = this.r, sh = r.shadowMap; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); const ac = r.autoClear; sh.needsUpdate = false; r.autoClear = false; let s = this.rt; if (vig && this.glow) { this.m.forEach((t, i) => { this.down.uniforms.t.value = s.texture; this.down.uniforms.p.value.set(1 / s.width, 1 / s.height); this.down.uniforms.k.value = i ? 0 : 1.15; this.pass(this.down, t); s = t; }); for (let i = this.m.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.m[i].texture; this.up.uniforms.p.value.set(1 / this.m[i].width, 1 / this.m[i].height); this.pass(this.up, this.m[i - 1]); } } const u = this.fin.uniforms, sa = vig && this.sao; if (sa) { const a = this.ao.uniforms, f = Math.tan(cam.fov * Math.PI / 360); a.t.value = this.rt.depthTexture; a.p.value.set(1 / this.w, 1 / this.h); a.c.value.set(cam.near, cam.far, f * cam.aspect, f); this.pass(this.ao, this.ro); u.o.value = this.ro.texture; u.p.value.set(2 / this.w, 2 / this.h); } u.ao.value = sa ? 1 : 0; u.dk.value = vig ? M.shared.uDusk.value : 0; u.t.value = this.rt.texture; u.b.value = this.m[0].texture; u.vig.value = vig; u.g.value = vig && this.glow ? .4 : 0; this.pass(this.fin, null); r.autoClear = ac; }
}
class Particles {
  constructor(scene, add, max) {
    const q = new T.PlaneGeometry(1, 1), g = this.g = new T.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); this.P = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.C = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.S = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2); for (const b of [this.P, this.C, this.S]) b.setUsage(T.DynamicDrawUsage); g.setAttribute('aP', this.P); g.setAttribute('aC', this.C); g.setAttribute('aS', this.S); this.max = max; this.l = [];
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { ...M.shared }, vertexShader: 'attribute vec4 aP,aC;attribute vec2 aS;varying vec2 vU;varying vec4 vC;varying float vS;void main(){vU=uv;vC=aC;vS=aS.y;vec4 v=viewMatrix*vec4(aP.xyz,1.);float c=cos(aS.x),s=sin(aS.x);v.xy+=mat2(c,s,-s,c)*position.xy*aP.w;gl_Position=projectionMatrix*v;}',
      fragmentShader: `varying vec2 vU;varying vec4 vC;varying float vS;uniform sampler2D uNoise;void main(){vec2 p=(vU-.5)*2.;float d=length(p),a;if(vS<0.){a=max(smoothstep(.34,.24,abs(p.x))*smoothstep(.95,.85,abs(p.y)),smoothstep(.34,.24,abs(p.y))*smoothstep(.95,.85,abs(p.x)));}else{float n=texture2D(uNoise,vU*.3+vS).g;a=smoothstep(1.,${add ? '0.' : '.2'},d+(n-.5)*${add ? '.5' : '.9'});}gl_FragColor=vec4(vC.rgb,vC.a*a);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` });
    this.m = new T.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = add ? 12 : 10; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, c, a, g = 0, plus) { if (this.l.length >= this.max) this.l.shift(); this.l.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, c, a, g, r: plus ? 0 : Math.random() * 6.28, sd: plus ? -1 : Math.random() }); }
  update(dt) { let n = 0; const L = this.l; for (let i = 0; i < L.length; i++) { const p = L[i]; p.t += dt; if (p.t >= p.life) continue; L[n] = p; p.vy -= p.g * dt; const d = 1 - Math.min(.9, 1.2 * dt); p.vx *= d; p.vz *= d; if (!p.g) p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = p.t / p.life; this.P.setXYZW(n, p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * Math.sqrt(k)); this.C.setXYZW(n, p.c.r, p.c.g, p.c.b, p.a * (k < .12 ? k / .12 : 1 - (k - .12) / .88)); this.S.setXY(n, p.r, p.sd); n++; } L.length = n; this.g.instanceCount = n; this.m.visible = n > 0; this.P.needsUpdate = this.C.needsUpdate = this.S.needsUpdate = true; }
}
const PC = { petal: lin('#f6b9d0'), smoke: lin('#6d675f'), dark: lin('#33302e'), dust: lin('#b39a72'), fire: new T.Color(2.4, .75, .12), spark: new T.Color(3, 1.7, .5), flash: new T.Color(3, 2.2, 1.1), blue: new T.Color(.35, 1.7, 2.8), heal: new T.Color(.35, 2.2, .7), gold: new T.Color(2.4, 1.6, .3), white: lin('#f2efe6'), splash: lin('#dff5f5'), team: lin('#c9b48a'), fly: new T.Color(1.7, 2, .4), purple: new T.Color(1, .7, 2.6), red: new T.Color(2.8, .4, .25) };

class View {
  constructor(canvas) {
    this.KH = KH;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); r.outputEncoding = T.LinearEncoding; r.toneMapping = T.NoToneMapping; this.post = new Post(r); this.post.sao = true; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(38, 1, 1, 1900); this.fogC = new T.Color(.45, .66, .84); this.scene.fog = new T.Fog(this.fogC, 260, 760);
    const s = this.sun = new T.DirectionalLight(new T.Color(1, .87, .66), 2.95); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.0006; s.shadow.normalBias = .05; this.scene.add(s, s.target); this.hemi = new T.HemisphereLight(new T.Color(.62, .78, 1), new T.Color(.34, .34, .2), .6); this.scene.add(this.hemi);
    this.sky = World.sky(SUN); this.scene.add(this.sky); const es = new T.Scene(); es.add(World.sky(SUN)); const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(es, .04, .1, 10).texture;
    this.bones = Fig.boneTex(ROWS); this.row = 0; this.unitMat = Fig.material(this.bones); this.unitDep = Fig.depthMat(this.bones); this.still = Fig.material(null, { big: 1 }); World.mat = this.still; this.troops = {}; this.blds = {}; this.shots = {}; for (const k in Fig.lib) if (k.startsWith('s_') && k !== 's_plane') this.shots[k.slice(2)] = new Pool(this.scene, Fig.lib[k][0], this.still, 120, ['rock', 'meteor', 'ball', 'rocket', 'jar'].includes(k.slice(2)));
    this.fly = []; this.plane = new Pool(this.scene, Fig.lib.s_plane[0], this.still, 9); this.planes = []; this.fx = []; this.trailP = null; this.cache = {};
    this.pn = new Particles(this.scene, false, 900); this.pa = new Particles(this.scene, true, 900);
    // anneaux au sol, barres de vie
    const quad = (max, frag, vert, attrs) => { const q = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const o = {}; for (const k in attrs) { o[k] = new T.InstancedBufferAttribute(new Float32Array(max * attrs[k]), attrs[k]); o[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, o[k]); } const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uTime: M.shared.uTime, uNoise: M.shared.uNoise }, vertexShader: vert, fragmentShader: frag })); m.frustumCulled = false; this.scene.add(m); return { ...o, g, m, n: 0, max }; };
    this.rings = quad(900, `varying vec2 vU;varying vec4 vC;varying float vM;uniform sampler2D uNoise;uniform float uTime;void main(){vec2 p=(vU-.5)*2.;float d=length(p),w=fwidth(d),a;if(vM<.5)a=smoothstep(1.,1.-w*2.,d)*(.28+.6*smoothstep(.72-w,.72+w,d));else if(vM<1.5){a=smoothstep(1.,1.-w*2.,d)*(smoothstep(.86-w,.86+w,d)+.12);}else if(vM>3.5){float n=texture2D(uNoise,p*.13+vC.rg*3.).g*.7+texture2D(uNoise,p*.4+vC.rg*5.).b*.3;a=smoothstep(1.,.25,d+(n-.5)*1.1);gl_FragColor=vec4(vec3(.018,.014,.011)+.05*smoothstep(.5,.9,n),a*vC.a);return;}else if(vM>2.5){a=smoothstep(1.,1.-w*2.5,d);}else{float t=atan(p.y,p.x)*12./6.2832-uTime*.6;a=smoothstep(1.,1.-w*2.,d)*(smoothstep(.95-w,.95+w,d)*step(.35,fract(t))+.1*d);}gl_FragColor=vec4(vC.rgb,vC.a*a);
      #include <encodings_fragment>
      }`, 'attribute vec4 aP,aC;attribute float aM;varying vec2 vU;varying vec4 vC;varying float vM;void main(){vU=uv;vC=aC;vM=aM;gl_Position=projectionMatrix*viewMatrix*vec4(aP.x+position.x*aP.w*2.,aP.y,aP.z-position.y*aP.w*2.,1.);}', { aP: 4, aC: 4, aM: 1 }); this.rings.m.renderOrder = 3;
    this.bars = quad(260, `varying vec2 vU;varying vec4 vC;varying float vH;void main(){vec2 p=vU;vec3 c=p.x<vH?mix(vC.rgb*.8,vC.rgb*1.25,p.y):vec3(.05);float b=step(.04,p.x)*step(p.x,.96)*step(.2,p.y)*step(p.y,.8);gl_FragColor=vec4(mix(vec3(.02),c,b),.92);
      #include <encodings_fragment>
      }`, 'attribute vec4 aP,aC;varying vec2 vU;varying vec4 vC;varying float vH;void main(){vU=uv;vC=aC;vH=aP.w;vec4 v=viewMatrix*vec4(aP.xyz,1.);v.xy+=position.xy*vec2(aC.a,.24);v.z+=1.;gl_Position=projectionMatrix*v;}', { aP: 4, aC: 4 }); this.bars.m.renderOrder = 14; this.bars.m.material.depthTest = false;
    // faisceau de la zone
    this.beam = new T.Mesh(new T.CylinderGeometry(1.5, 2.4, 34, 24, 1, true).translate(0, 17, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Color(1, 1, 1) }, uTime: M.shared.uTime, uNoise: M.shared.uNoise, uA: { value: 0 } }, vertexShader: 'varying vec2 vU;varying float vF;void main(){vU=uv;vec3 n=normalize(normalMatrix*normal);vec4 v=modelViewMatrix*vec4(position,1.);vF=abs(dot(n,normalize(-v.xyz)));gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 vU;varying float vF;uniform vec3 uC;uniform float uTime,uA;uniform sampler2D uNoise;void main(){float n=texture2D(uNoise,vec2(vU.x*2.,vU.y*.6-uTime*.12)).g;gl_FragColor=vec4(uC*(.7+n),uA*pow(1.-vU.y,1.6)*vF*(.35+n*.7));\n#include <encodings_fragment>\n}' })); this.beam.position.y = 1; this.beam.renderOrder = 11; this.scene.add(this.beam); this.lights = [this.beam]; // une colonne de lumière par mine
    this.orbs = []; this.beams = []; this.marks = []; this.pulse = 0;
    this.obm = new T.Mesh(new T.CylinderGeometry(1, 1, 90, 20, 1, true).translate(0, 45, 0), this.beam.material.clone()); this.obm.material.uniforms.uTime = M.shared.uTime; this.obm.material.uniforms.uNoise = M.shared.uNoise; this.obm.material.fragmentShader = 'varying vec2 vU;varying float vF;uniform vec3 uC;uniform float uTime,uA;uniform sampler2D uNoise;void main(){float n=texture2D(uNoise,vec2(vU.x*3.,vU.y*4.+uTime*2.)).g;gl_FragColor=vec4(mix(uC*.45,vec3(.9,1.,1.),pow(vF,5.))*(.7+n*.5),uA*(.2+vF*.7)*(.6+n*.5));}'; this.obm.visible = false; this.obm.renderOrder = 11; this.scene.add(this.obm);
    this.tgt = new T.Vector3(); this.goal = { x: 0, z: 0, d: 52 }; this.dist = 52; this.shake = 0; this.menu = true; this.menuA = .5; this.sel = new Set(); this.me = -1; this.cols = COLORS.map((_, i) => i); this.q = 1; this.lv = innerWidth < 900 && matchMedia('(pointer:coarse)').matches ? 1 : 0; this.fps = 60; this.onSound = () => {}; this.size();
  }
  // paliers de fluidité : on allège l'image avant de perdre en souplesse
  start() { // point de départ selon la carte graphique
    const g = this.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; let k = /swiftshader|llvmpipe|software/i.test(n) ? 3 : /intel|uhd|iris|mali|adreno|powervr|radeon\(tm\) graphics|vega \d/i.test(n) ? 2 : 0; if (/arc/i.test(n)) k = 1; while (this.lv < k) this.lighter();
  }
  lighter() { if (this.lv > 3) return; const l = ++this.lv; this.q = [1, 1, .9, .85, .65][l]; this.post.aa = [4, 4, 2, 2, 0][l]; this.post.w = 0; this.post.glow = l < 4; this.post.sao = l < 3; if (l > 1) { const s = this.sun.shadow; s.mapSize.set(1024, 1024); if (s.map) { s.map.dispose(); s.map = null; } } this.size(); }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, [2, 1.5, 1.25, 1, 1][this.lv]) * this.q); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const pr = this.r.getPixelRatio(); this.post.size(Math.floor(w * pr), Math.floor(h * pr)); }
  setMap(n) { if (this.world && this.world.map.n === n) return; if (this.world) { this.scene.remove(this.world.group, this.cl); this.world.dispose(); } this.world = World.build(n, Fig.lib); this.world.water.uniforms.uSun.value = SUN; this.world.water.uniforms.uFog.value = this.fogC; this.scene.add(this.world.group); this.cl = World.clouds(this.world.map.R); this.scene.add(this.cl); }
  reset(n, me) { this.setMap(n); this.u = new Map(); this.dead = []; this.s = null; this.clock = null; this.me = me; this.fly = []; this.planes = []; this.beams = []; this.fx = []; this.marks = []; this.trailP = null; this.lastE = -1; this.sel.clear(); this.th = {}; this.pn.l.length = this.pa.l.length = 0; this.age = []; this.pop = []; if (me >= 0) { const b = this.world.map.bases[me]; this.rot = Math.PI / 2 - b.a; this.focus(b.x, b.z, 1); } else this.rot = 0; }
  focus(x, z, snap) { this.goal.x = x; this.goal.z = z; if (snap) { this.tgt.set(x, 0, z); } }
  col(i) { return LC[this.cols[i]] || LC[0]; }
  css(i) { return COLORS[this.cols[i]] || COLORS[0]; }

  /* nouvel instantané ; delay = tampon d'interpolation en secondes */
  snap(s, delay = .1) {
    const t = s.tick / G.TPS; if (this.s && s.tick <= this.s.tick) return; if (this.clock === null || Math.abs(this.clock - (t - delay)) > 1) this.clock = t - delay; this.delay = delay; this.last = t; this.lastAt = performance.now(); const prev = this.s; this.s = s;
    const seen = new Set();
    for (const q of s.units) {
      seen.add(q.id); let v = this.u.get(q.id); if (v && (v.o !== q.o || v.t !== q.t)) { this.u.delete(q.id); v = null; }
      if (!v) { const b = this.world.map.bases[q.o]; v = { id: q.id, o: q.o, t: q.t, h: Math.atan2(Math.cos(b.inward), Math.sin(b.inward)), ph: Math.random() * 6, mv: 0, at: 0, m: 0, aim: 0, roll: 0, hh: 0, fl: 0, x: q.x, z: q.z, y: this.world.ground(q.x, q.z), sc: prev ? 0 : 1, sm: [], shot: q.shot, hpF: q.hpF, hs: q.hpF }; this.u.set(q.id, v); }
      if (q.shot !== v.shot && prev) this.fire(q, v); if (q.hpF < v.hpF - .002) v.fl = 1; if (v.t !== 3 && q.hpF > v.hpF + .02 && Math.random() < .6) this.pa.add(q.x + (Math.random() - .5), 2 + Math.random(), q.z, 0, 1.6, 0, .9, .5, .4, PC.heal, .9, 0, 1);
      v.shot = q.shot; v.hpF = q.hpF; v.age = q.age; v.tgt = q.tgt; v.mving = q.mv; v.slow = q.slow; v.sm.push([t, q.x, q.z]); if (v.sm.length > 7) v.sm.shift();
    }
    for (const [id, v] of this.u) if (!seen.has(id)) { this.u.delete(id); this.sel.delete(id); if (v.sc > .3) { v.dt = 0; v.at = 0; this.dead.push(v); const y = v.y; for (let i = 0; i < 5; i++) this.pn.add(v.x, y + .6, v.z, (Math.random() - .5) * 3, 1 + Math.random(), (Math.random() - .5) * 3, .8, .7, 2, PC.dust, .5); if (v.t === 2 || v.t === 4) this.boom(v.x, y + 1, v.z, .8); } }
    if (prev) s.players.forEach((p, i) => {
      const o = prev.players[i], b = this.world.map.bases[i]; if (p.shot !== o.shot && p.tgt) this.shootAt({ x: b.x, y: 9, z: b.z }, p.tgt, p.age, 'base', null, i); p.tur.forEach((t, k) => { const u = o.tur[k], q = b.slots[k]; if (t && u && t.shot !== u.shot && t.tgt) { const h = this.th[i * 4 + k]; if (h) h.at = 1; this.shootAt({ x: q.x, y: PY[p.age] + 1.6, z: q.z }, t.tgt, p.age, 't' + t.type, null, i); } if (u && !t && p.alive) this.boom(q.x, 2, q.z, 1.6); if (t && (!u || t.lvl > u.lvl)) for (let j = 0; j < 14; j++) this.pa.add(q.x + (Math.random() - .5) * 2, 1 + Math.random() * 3, q.z + (Math.random() - .5) * 2, 0, 2.5, 0, .8, .4, .1, PC.gold, 1); });
      if (o.alive && !p.alive) { for (let j = 0; j < 16; j++) setTimeout(() => this.boom(b.x + (Math.random() - .5) * 11, 1 + Math.random() * 5, b.z + (Math.random() - .5) * 11, 2 + Math.random()), j * 110); this.kick(1.4, b); }
      if (p.age > o.age) { this.age[i] = 1; for (let j = 0; j < 60; j++) { const a = Math.random() * 6.28, r = 7 + Math.random() * 2; this.pa.add(b.x + Math.cos(a) * r, Math.random() * 2, b.z + Math.sin(a) * r, 0, 5 + Math.random() * 6, 0, 1.5, .7, .1, PC.gold, 1); } this.onSound('age', b); }
    });
  }
  where(id) { if (!id) return null; if (id < G.BT) { const v = this.u.get(id); return v ? { x: v.x, y: v.y + 1.2, z: v.z, v } : null; } const o = id - G.BT >> 3, s = id - G.BT & 7, b = this.world.map.bases[o]; if (!b) return null; if (s === 7) return { x: b.x, y: 3.2, z: b.z, base: 1 }; const q = b.slots[s]; return q && { x: q.x, y: 2.4, z: q.z }; }
  // ennemi du tireur le plus proche d'un point : même règle que le moteur quand la cible tombe avant l'impact
  nextTo(p, o) { let b = null, bd = 6; const al = this.s ? this.s.players[o]?.ally : -1; for (const v of this.u.values()) if (v.o !== o && v.o !== al) { const d = hyp(v.x - p.x, v.z - p.z) - G.UNITS[v.t].r; if (d < bd) { bd = d; b = v; } } return b; }
  fire(q, v) {
    const rig = this.rig(q.age, q.t), melee = ['melee', 'spear', 'saber', 'lance', 'pike'].includes(rig.pose); v.at = melee ? .26 : .001; const T0 = this.where(q.tgt); if (!T0) return; const R = G.UNITS[q.t].range, r = R.length ? R[q.age] : R;
    if (q.t === 3) { for (let i = 0; i < 5; i++) this.pa.add(T0.x + (Math.random() - .5) * 1.4, T0.y + Math.random() * .8, T0.z + (Math.random() - .5) * 1.4, 0, 1.7, 0, .9, .55, .4, PC.heal, .95, 0, 1); this.fly.push({ k: 'heal', a: { x: v.x, y: v.y + 3.4, z: v.z }, b: T0, t: 0, d: .25 }); return; }
    if (r < 4) { const dx = T0.x - v.x, dz = T0.z - v.z, l = hyp(dx, dz) || 1, o = Math.max(0, T0.base ? l - 8 : l - .7); for (let i = 0; i < 4; i++) this.pa.add(v.x + dx / l * o, T0.y + .4, v.z + dz / l * o, (Math.random() - .5) * 6, 2 + Math.random() * 2.5, (Math.random() - .5) * 6, .28, .26, .04, q.age > 8 ? PC.purple : q.age > 7 ? PC.blue : PC.spark, 1, 9); this.onSound(q.t === 2 ? 'thud' : 'hit', v); return; }
    const h = Math.atan2(T0.x - v.x, T0.z - v.z), f = q.t === 4 ? 1.8 : q.t === 2 ? 3.4 : 1.3, y = q.t === 4 ? 2.4 : q.t === 2 ? 2 : 2.15; this.shootAt({ x: v.x + Math.sin(h) * f, y: v.y + y, z: v.z + Math.cos(h) * f }, q.tgt, q.age, q.t === 4 ? 'siege' : q.t === 2 ? 'tank' : 'r', T0, q.o);
  }
  // sur une base, l'impact est au pied du mur et non au centre du château
  shootAt(a, id, age, kind, T0, o) {
    let b = T0 || this.where(id); if (!b) return; if (b.base) { const l = hyp(a.x - b.x, a.z - b.z) || 1; b = { x: b.x + (a.x - b.x) / l * 6, y: 2.6, z: b.z + (a.z - b.z) / l * 6 }; } const d = hyp(b.x - a.x, b.z - a.z), hi = age > 7; let k, sp = 38, arc = 0, trail = 0, big = 0, fl = 0; const gun = age > 3 && !hi;
    if (kind === 'r' || kind === 't0' || kind === 'base') { k = ['pebble', 'arrow', 'arrow', 'arrow', 'tracer', 'tracer', 'tracer', 'tracer', 'laser', 'quant'][age]; if (kind === 'base' && age < 1) k = 'rock'; if (kind === 't0' && age > 0 && age < 4) k = 'bolt'; arc = age < 4 ? .15 : 0; fl = age > 3 ? 1 : 0; }
    else if (kind === 'tank') { k = age > 8 ? 'quant' : hi ? 'laser' : 'shell'; fl = 2; big = 1; } else if (kind === 't2') { k = age < 5 ? 'mud' : 'frost'; arc = .14; sp = 22; }
    else { k = ['rock', 'jar', kind === 'siege' ? 'bolt' : 'rock', 'rock', 'ball', 'ball', 'shell', 'rocket', 'plasma', 'void'][age]; sp = kind === 'siege' ? 20 : 22; arc = hi ? .12 : kind === 'siege' && (age === 2 || age === 5) ? .12 : .34; big = 1.5; trail = age === 1 ? 3 : age > 3 ? 1 : 0; fl = age > 3 ? 2 : 0; }
    if (this.fly.length < 240) this.fly.push({ k, a, b, id, o, t: 0, d: Math.max(.06, d / sp), arc: arc * d, trail, big, age });
    if (fl) { this.pa.add(a.x, a.y, a.z, 0, 0, 0, .1, .9 * fl, 1.6 * fl, age > 8 ? PC.purple : hi ? PC.blue : PC.flash, 1); if (!hi) for (let i = 0; i < fl * 2; i++) this.pn.add(a.x, a.y, a.z, (b.x - a.x) / d * 2 + Math.random() - .5, .5 + Math.random() * .6, (b.z - a.z) / d * 2 + Math.random() - .5, 1.2, .3 * fl, 1.3 * fl, PC.white, age < 7 ? .5 : .22); }
    void gun; this.onSound(hi ? 'laser' : age > 3 ? (big ? 'cannon' : 'shot') : big ? 'throw' : 'bow', a);
  }
  boom(x, y, z, s, blue) {
    { const g = this.world.ground(x, z); if (s >= 1 && y - g < 2 && g > 0) { this.marks.push({ x, z, r: s * 1.5, t: 0, c: { r: Math.random(), g: Math.random(), b: 0 } }); if (this.marks.length > 60) this.marks.shift(); } }
    this.pa.add(x, y, z, 0, 0, 0, .18, s * 1.6, s * 3.2, blue ? blue > 1 ? PC.purple : PC.blue : PC.flash, 1); for (let i = 0; i < 5 * s; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 3 * s; this.pa.add(x, y, z, Math.cos(a) * v * .5, 1 + Math.random() * 2, Math.sin(a) * v * .5, .4 + Math.random() * .3, s * .7, s * 1.5, blue ? blue > 1 ? PC.purple : PC.blue : PC.fire, .9); this.pa.add(x, y, z, Math.cos(a) * v * 1.6, 3 + Math.random() * 5, Math.sin(a) * v * 1.6, .7, .22, .05, blue ? blue > 1 ? PC.purple : PC.blue : PC.spark, 1, 12); } for (let i = 0; i < 3 * s; i++) this.pn.add(x + (Math.random() - .5) * s, y, z + (Math.random() - .5) * s, (Math.random() - .5) * 2, 1.4 + Math.random() * 1.6, (Math.random() - .5) * 2, 1.4 + Math.random(), s * .7, s * 2.4, Math.random() < .5 ? PC.dark : PC.smoke, .5); if (s >= 1) this.onSound('boom', { x, z }, s);
  }
  kick(a, p) { if (reduced) return; const d = p ? hyp(p.x - this.tgt.x, p.z - this.tgt.z) : 0; this.shake = Math.max(this.shake, a * clamp(1 - d / 70, 0, 1)); }
  special(o, age, x, z) {
    const R = G.SP_R, D = G.SP_DUR, rp = () => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; }; this.beams.push({ x, z, t: 0, d: D + .8, o, age }); const w = this.world; this.onSound('charge', { x, z });
    const S = { 0: ['meteor', 13, 2.4, 2, 1.3], 3: ['arrow', 54, .5, 3, 1.4], 4: ['ball', 20, 1.5, 1, 1.5], 5: ['ball', 26, 1.9, 2, 1.9], 6: ['shell', 30, 1.9, 0, 1.9], 7: ['bomb', 22, 2, 0, 1.2] }[age]; if (!S) return; const [k, n, big, trail, sc] = S;
    for (let i = 0; i < n; i++) { const b = rp(); b.y = w.ground(b.x, b.z); const a = age === 7 ? { x: b.x, y: 26, z: b.z } : age === 6 ? { x: b.x - 9, y: 42, z: b.z - 5 } : { x: b.x - 26 - Math.random() * 6, y: 34, z: b.z - 14 }, dl = age === 7 ? .6 + (b.x - x + R) / (2 * R) * 2.4 : i / n * D; this.fly.push({ k, a, b, t: -dl, d: age === 7 ? .75 : age === 6 ? .5 : .85, arc: 0, trail, big, sky: 1, age, sc }); }
    if (age === 7) for (let i = 0; i < 3; i++) this.planes.push({ x: x - 85 - (i ? 9 : 0), z: z + (i === 1 ? 10 : i === 2 ? -10 : 0), t: 0, o });
  }
  // effets continus des pouvoirs sans projectile
  aura(b, dt) {
    const R = G.SP_R, rnd = Math.random, g = this.world.ground(b.x, b.z);
    if (b.age === 1) for (let i = 0; i < dt * 420; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * R, s = 7 + rnd() * 5; this.pn.add(b.x + Math.cos(a) * r, g + .5 + rnd() * 5, b.z + Math.sin(a) * r, -Math.sin(a) * s, (rnd() - .5) * 3, Math.cos(a) * s, .5, .75, .5, i % 3 ? PC.dark : PC.dust, .95); }
    else if (b.age === 2) { b.n = b.n || 0; if (b.t > b.n * .17 && b.t < G.SP_DUR) { b.n++; const a = rnd() * 6.28, r = Math.sqrt(rnd()) * R, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, y = this.world.ground(x, z); this.fx.push({ k: 'flash', x, y, z, t: 0, d: .16, h: rnd() * 6 }); this.boom(x, y + .3, z, 1.1, 1); this.kick(.4, b); } }
    else if (b.age === 9) { const k = Math.min(1, b.t * 1.4) * Math.min(1, (b.d - b.t) * 2.5); this.fx.push({ k: 'void', x: b.x, y: g + 5.5, z: b.z, t: 0, d: 0, s: k * (6.4 + Math.sin(b.t * 9) * .2), h: b.t * 3 }); for (let i = 0; i < dt * 300; i++) { const a = rnd() * 6.28, r = R * (.6 + rnd() * .6), s = 15; this.pa.add(b.x + Math.cos(a) * r, g + rnd() * 3, b.z + Math.sin(a) * r, (-Math.cos(a) - Math.sin(a) * .8) * s, 4, (-Math.sin(a) + Math.cos(a) * .8) * s, .5, 1.1, .3, i % 2 ? PC.purple : PC.fire, .9); } if (rnd() < dt * 5) this.kick(.5, b); }
  }

  /* couche "bâtiment" à l'écran */
  screen(x, y, z) { va.set(x, y, z).project(this.cam); return { x: (va.x * .5 + .5) * innerWidth, y: (-va.y * .5 + .5) * innerHeight, ok: va.z < 1 }; }
  pick(sx, sy) { va.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1, .5).unproject(this.cam).sub(this.cam.position); const t = (.4 - this.cam.position.y) / va.y; if (t < 0) return null; return { x: this.cam.position.x + va.x * t, z: this.cam.position.z + va.z * t }; }
  // ce que le pointeur désigne vraiment à l'écran : une troupe (corps entier) ou un château, pas le sol derrière
  aimed(sx, sy, ok) {
    let best = null, bd = 1;
    for (const v of this.u.values()) if (ok(v.o)) { const a = this.screen(v.x, v.y, v.z), h = v.t === 2 || v.t === 4 ? 4 : 3.4, b = this.screen(v.x, v.y + h, v.z); if (!a.ok) continue; const px = Math.max(1, Math.abs(a.y - b.y)), w = Math.max(14, px * (G.UNITS[v.t].r > 1 ? .75 : .42)), dy = Math.max(0, sy - a.y, b.y - sy), d = hyp(sx - (a.x + b.x) / 2, dy) / w; if (d < bd) { bd = d; best = { id: v.id, x: v.x, z: v.z }; } }
    return best;
  }
  castle(sx, sy) {
    if (!this.s) return -1; let best = -1, bd = 1e9;
    this.s.players.forEach((p, i) => { if (!p.alive) return; const b = this.world.map.bases[i], a = this.screen(b.x, .4, b.z), t = this.screen(b.x, KH[p.age] - 2.5, b.z); if (!a.ok) return; const s = this.screen(b.x + Math.cos(this.rot) * 8.6, .4, b.z - Math.sin(this.rot) * 8.6), w = hyp(s.x - a.x, s.y - a.y); if (Math.abs(sx - a.x) < w && sy < a.y + w * .8 && sy > t.y - w * .15) { const d = hyp(sx - a.x, sy - a.y); if (d < bd) { bd = d; best = i; } } });
    return best;
  }
  ring(x, z, r, c, a, m) { const R = this.rings; if (R.n >= R.max) return; R.aP.setXYZW(R.n, x, Math.max(m === 0 ? -9 : .45, this.world.ground(x, z)) + .09, z, r); R.aC.setXYZW(R.n, c.r, c.g, c.b, a); R.aM.setX(R.n, m); R.n++; }
  bar(x, y, z, f, c, w) { const B = this.bars; if (B.n >= B.max) return; B.aP.setXYZW(B.n, x, y, z, f); B.aC.setXYZW(B.n, c.r, c.g, c.b, w); B.n++; }

  frame(dt) {
    if (!this.world) return; const S = this.s, w = this.world, time = M.shared.uTime.value += dt;
    /* caméra */
    if (this.menu) { this.menuA += dt * (reduced ? .008 : .028); const R = w.map.RB, a = this.menuA; this.tgt.set(Math.cos(a) * R * .12, 1, Math.sin(a) * R * .12); this.cam.position.set(Math.cos(a) * 40, 27 + Math.sin(a * 1.7) * 3, Math.sin(a) * 40); this.tgt.set(0, 2, 0); this.cam.lookAt(0, 5, 0); this.dist = 52; void R; }
    else {
      const M2 = w.map.R; const gr = hyp(this.goal.x, this.goal.z); if (gr > M2) { this.goal.x *= M2 / gr; this.goal.z *= M2 / gr; } this.goal.d = clamp(this.goal.d, 22, Math.min(190, 70 + M2 * .75)); this.dist = damp(this.dist, this.goal.d, 9, dt); this.tgt.x = damp(this.tgt.x, this.goal.x, 14, dt); this.tgt.z = damp(this.tgt.z, this.goal.z, 14, dt);
      const k = clamp((this.dist - 24) / 110, 0, 1), pitch = .66 + k * .42, c = Math.cos(pitch) * this.dist, y = Math.sin(pitch) * this.dist; this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * this.shake * .5;
      this.cam.position.set(this.tgt.x + Math.sin(this.rot) * c + (Math.random() - .5) * sh, y + (Math.random() - .5) * sh, this.tgt.z + Math.cos(this.rot) * c + (Math.random() - .5) * sh); this.cam.lookAt(this.tgt.x, 0, this.tgt.z);
    }
    this.cam.updateMatrixWorld(); const ext = this.menu ? 78 : clamp(this.dist * .92, 32, 135), sc = this.sun.shadow.camera; if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 1; sc.far = 330; sc.updateProjectionMatrix(); }
    this.light(dt);
    const tx = ext / 256, sx = Math.round(this.tgt.x / tx) * tx, sz = Math.round((this.tgt.z - (this.menu ? 0 : ext * .12)) / tx) * tx; this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + SUN.x * 2, SUN.y * 2, sz + SUN.z * 2);
    this.cl.material.uniforms.uOp.value = this.menu ? .3 : .06 + .26 * World.sm(80, 170, this.dist);
    w.lv = this.lv; w.tick(dt, time, this.cam, this.tgt, this.dist, this.menu, s => { if (s[3] === 2) this.pn.add(s[0] + (Math.random() - .5) * 2, s[1], s[2] + (Math.random() - .5) * 2, 0, 1.2, 0, 1.2, .8, 2.6, PC.splash, .3); else this.pn.add(s[0], s[1], s[2], .5, 1.3, .2, 4.5, s[3] ? .4 : .6, s[3] ? 1.8 : 3, PC.white, .2); });
    this.row = 0; this.rings.n = this.bars.n = 0; this.marks = this.marks.filter(k => { k.t += dt; this.ring(k.x, k.z, k.r, k.c, .8 * Math.min(1, k.t * 8) * (1 - k.t / 26), 4); return k.t < 26; }); const rt = this.clock === null ? 0 : this.clock;
    if (S) {
      // horloge : suit l'hôte sans à-coups
      const target = this.last - this.delay + Math.min(.25, (performance.now() - this.lastAt) / 1000); this.clock += dt; this.clock += clamp((target - this.clock) * .08, -.02, .02);
      const lim = this.last + .15; if (this.clock > lim) this.clock = lim;
      this.units(dt, rt); this.buildings(dt, S); this.zone(S, dt, time);
    }
    if (this.extra) this.extra(); this.projectiles(dt); this.pn.update(dt); this.pa.update(dt);
    for (const k in this.troops) this.troops[k].flush(); for (const k in this.blds) this.blds[k].flush(); for (const k in this.shots) this.shots[k].flush(); this.plane.flush(); this.bones.needsUpdate = true;
    for (const q of [this.rings, this.bars]) { q.g.instanceCount = q.n; q.m.visible = q.n > 0; q.aP.needsUpdate = q.aC.needsUpdate = true; if (q.aM) q.aM.needsUpdate = true; }
    { const sm = this.r.shadowMap; this.fr = (this.fr || 0) + 1; sm.autoUpdate = false; sm.needsUpdate = this.lv < 2 || !this.sun.shadow.map || this.fr % (this.lv < 4 ? 2 : 3) === 0; }
    this.post.render(this.scene, this.cam);
  }
  // le jour avance avec la partie : grand soleil, lumière dorée, puis crépuscule
  light(dt) {
    const m = this.s ? this.s.tick / G.TPS / 60 : 0, D = m < 10 ? 0 : m < 17 ? (m - 10) / 7 * .5 : Math.min(1, .5 + (m - 17) / 14), a = Math.min(1, D * 2), b = Math.max(0, D * 2 - 1), L = (c, x, y, z) => { for (const [i, k] of ['r', 'g', 'b'].entries()) c[k] = (x[i] + (y[i] - x[i]) * a) * (1 - b) + z[i] * b; }; M.shared.uDusk.value = D;
    L(this.sun.color, [1, .87, .66], [1, .68, .36], [1, .55, .4]); this.sun.intensity = 2.95 - .1 * a - 1 * b; L(this.hemi.color, [.62, .78, 1], [.7, .68, .85], [.5, .46, .95]); this.hemi.intensity = .6 + .1 * b; L(M.shared.uDay.value, [1, 1, 1], [1, .84, .68], [.62, .5, .66]); L(this.fogC, [.45, .66, .84], [.78, .6, .48], [.4, .29, .44]); SUN.lerpVectors(SUN0, SUN1, D);
    // lucioles
    if (D > .55 && !this.menu && Math.random() < dt * 14) { const x = this.tgt.x + (Math.random() - .5) * 60, z = this.tgt.z + (Math.random() - .5) * 46, g = this.world.ground(x, z); if (g > 0 && this.world.map.roadD(x, z) > 2) this.pa.add(x, g + .5 + Math.random() * 2, z, (Math.random() - .5) * 1.6, .25, (Math.random() - .5) * 1.6, 3.2, .3, .2, PC.fly, .9); }
  }
  units(dt, rt) {
    const w = this.world;
    for (const v of this.u.values()) {
      const s = v.sm; let i = s.length - 1; while (i > 0 && s[i - 1][0] > rt) i--; const b = s[i], a = s[Math.max(0, i - 1)]; let k = b[0] > a[0] ? (rt - a[0]) / (b[0] - a[0]) : 1; k = clamp(k, 0, 1.25); const nx = a[1] + (b[1] - a[1]) * k, nz = a[2] + (b[2] - a[2]) * k;
      const vx = nx - v.x, vz = nz - v.z, sp = hyp(vx, vz) / Math.max(dt, .001); v.x = nx; v.z = nz; const g = w.ground(nx, nz), wet = g < World.WATER - .1; v.y = damp(v.y, wet ? Math.max(g, World.WATER - .75) : g, 14, dt);
      const age = this.age0(v.age), rig = this.rig(v.age, v.t), foot = rig.k === 'human', horse = rig.beast === 'horse', sc = foot ? 1.75 : rig.k === 'mount' ? (horse ? 1.5 : 1.2) : rig.k === 'mech' ? 1.25 : 1.32, moving = v.mving && sp > .6; v.sp = damp(v.sp || 0, moving ? Math.min(sp, 14) : 0, 8, dt);
      v.mv = damp(v.mv, moving ? 1 : 0, 9, dt); const amp = v.amp = clamp(.17 + v.sp / sc * .072, .2, .56), cyc = foot ? 4 * amp : horse ? 1.7 + 1.9 * Math.min(1, amp / .5) : rig.k === 'mech' ? 2.5 : 2.2; v.ph += moving ? dt * Math.min(sp, 14) / (cyc * sc) * 6.283 : 0; v.roll += moving ? dt * sp / sc : 0;
      v.sc = Math.min(1, v.sc + dt * 4); v.fl = Math.max(0, v.fl - dt * 6); if (v.at > 0) { v.at += dt / (v.t === 4 ? 1.7 : v.t === 1 ? 1.05 : v.t === 2 ? .9 : .7); if (v.at >= 1) v.at = 0; } v.hs = damp(v.hs, v.hpF, 10, dt);
      const turret = rig.k === 'vehicle' && rig.turret && rig.fire === 1 || rig.k === 'mech'; let h = v.h; const L = v.tgt ? this.where(v.tgt) : null, th = L ? Math.atan2(L.x - v.x, L.z - v.z) : 0; if (sp > .8 && moving) h = Math.atan2(vx, vz); else if (L && !turret) h = th; v.h += angD(v.h, h) * (1 - Math.exp(-(foot ? 11 : 6) * dt)); v.m = damp(v.m, L && !moving && v.t !== 3 ? 1 : 0, 9, dt);
      if (turret) { let a = L ? angD(v.h, th) : 0; if (rig.k === 'mech') a = clamp(a, -2.2, 2.2); v.aim += angD(v.aim, a) * (1 - Math.exp(-7 * dt)); }
      const cd = hyp(v.x - this.cam.position.x, v.z - this.cam.position.z) + this.cam.position.y * .6, y = v.y;
      if (!this.hidden(v.x, v.y + 1.5, v.z, 7)) this.draw(rig, age, v, cd, v.x, y, v.z, v.h, sc * (.3 + .7 * v.sc), 0, 0, v.fl, dt);
      const r = G.UNITS[v.t].r * 1.3 + .15, sel = this.sel.has(v.id); if (!this.menu) { this.ring(v.x, v.z, r, this.col(v.o), sel ? 1 : .62, 0); if (sel) this.ring(v.x, v.z, r + .3, PC.white, 1, 1); if (v.hs < .985 || sel) this.bar(v.x, y + (foot ? 4 : rig.beast ? horse ? 5 : 6.8 : rig.k === 'mech' ? 5.5 : 4.1), v.z, v.hs, this.col(v.o), foot ? 1.5 : 2.4); }
      if (moving && Math.random() < dt * (wet ? 7 : v.t === 2 ? 7 : 2.2)) this.pn.add(v.x, (wet ? World.WATER : v.y) + .15, v.z, (Math.random() - .5) * .8, wet ? 1.2 : .6, (Math.random() - .5) * .8, .9, .3, v.t === 2 ? 2 : 1, wet ? PC.splash : PC.dust, wet ? .7 : .3);
      if (v.slow && Math.random() < dt * 4) this.pa.add(v.x, v.y + .5 + Math.random(), v.z, 0, .4, 0, .5, .4, .1, PC.purple, .6);
    }
    this.dead = this.dead.filter(v => (v.dt += dt) < 2.6); for (const v of this.dead) { const rig = this.rig(v.age, v.t), foot = rig.k === 'human', k = Math.min(1, v.dt / (foot ? .55 : .8)), e = k * k, s = foot ? 1.75 : rig.beast === 'horse' ? 1.5 : 1.25, sink = Math.max(0, v.dt - 1.6) * 1.5; v.mv = damp(v.mv, 0, 8, dt); v.m = 0; const live = rig.k !== 'vehicle' && rig.k !== 'siege'; if (!live && Math.random() < dt * 9 && v.dt < 1.8) { this.pn.add(v.x, v.y + 1.5, v.z, .4, 2, 0, 1.6, .7, 2.6, PC.dark, .5); this.pa.add(v.x + Math.random() - .5, v.y + 1.2, v.z + Math.random() - .5, 0, 1.6, 0, .5, 1, .3, PC.fire, .8); }
      const side = v.id % 2 ? 1 : -1; this.draw(rig, this.age0(v.age), v, 60, v.x, v.y - sink + (foot ? .22 * e : live ? .55 * e : 0), v.z, v.h, s, foot && v.id % 3 ? -e * 1.5 : live ? 0 : .1 * e, foot && v.id % 3 ? 0 : live ? side * e * 1.45 : side * .12 * e, 0, dt); }
  }
  // âge affichable : celui demandé, ou le plus proche déjà chargé
  age0(a) { const R = Fig.load.ready; for (let d = 0; d < 10; d++) { if (R[a - d]) return a - d; if (R[a + d]) return a + d; } return 0; }
  rig(a, t) { return FigRig[this.age0(a)][t]; }
  hidden(x, y, z, r) { va.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); const d = -va.z; if (d < -r) return true; const f = Math.tan(this.cam.fov * Math.PI / 360) * d + r * 1.6; return Math.abs(va.y) > f || Math.abs(va.x) > f * this.cam.aspect + r; }
  draw(rig, age, v, cd, x, y, z, h, s, pit, rol, fl, dt) {
    if (this.row >= ROWS) return; const lod = cd < [44, 36, 26, 16, 10][this.lv] ? 0 : cd < [105, 95, 75, 55, 42][this.lv] ? 1 : 2, k = age + '|' + v.t + '|' + lod; const P = this.troops[k] || (this.troops[k] = new Troop(this.scene, Fig.load.ready[age]['u' + v.t][lod], this.unitMat, this.unitDep, 200));
    Rig.pose(rig, Rig.world(WM, x, y, z, h, s, pit, rol), { t: M.shared.uTime.value + v.id * .37, a: v.at, m: v.m, mv: v.mv, ph: v.ph, amp: v.amp || .3, id: v.id, aim: v.aim, roll: v.roll }, this.bones.image.data, this.row); P.put(this.row++, this.col(v.o), fl * .22); void dt;
  }
  bld(k, age, lod) { age = this.age0(age); const q = k + age + lod; return this.blds[q] || (this.blds[q] = new Pool(this.scene, Fig.load.ready[age][k][lod], this.still, 32)); }
  buildings(dt, S) {
    const map = this.world.map; S.players.forEach((p, i) => {
      const b = map.bases[i], ry = Math.atan2(Math.cos(b.inward), Math.sin(b.inward)) + (i === this.me ? Math.PI : 0), c = this.col(i), g = .46, cd = hyp(b.x - this.cam.position.x, b.z - this.cam.position.z), lod = cd > [130, 115, 90, 60, 0][this.lv] ? 1 : 0; this.age[i] = Math.max(0, (this.age[i] || 0) - dt * .8); if (this.hidden(b.x, 4, b.z, 17)) { if (!p.alive) return; }
      if (!p.alive) { dm.position.set(b.x, g - .4, b.z); dm.rotation.set(.05, ry, .06); dm.scale.set(KS, KS * .3, KS); dm.updateMatrix(); this.bld('k', p.age, 1).put(dm.matrix, { r: .1, g: .09, b: .08 }); if (Math.random() < dt * 6) this.pn.add(b.x + (Math.random() - .5) * 9, 1.5, b.z + (Math.random() - .5) * 9, .6, 2.4, 0, 4, 1.4, 6, PC.dark, .45); if (Math.random() < dt * 6) this.pa.add(b.x + (Math.random() - .5) * 8, 1, b.z + (Math.random() - .5) * 8, 0, 1.8, 0, .7, 1.4, .3, PC.fire, .7); return; }
      if (cd < 170 && this.lv < 4) this.alive(b, p, ry, g, dt * [1, 1, .7, .4][this.lv]);
      const pu = Math.sin(this.age[i] * 3.14) * .1; dm.position.set(b.x, g, b.z); dm.rotation.set(0, ry, 0); dm.scale.setScalar(KS * (1 + pu)); dm.updateMatrix(); this.bld('k', p.age, lod).put(dm.matrix, c, this.age[i] * .7);
      if (p.hpF < .7 && Math.random() < dt * (1 - p.hpF) * 12) { const a = i + Math.floor(Math.random() * 4) * 1.9, fx = b.x + Math.cos(a) * 4.4, fz = b.z + Math.sin(a) * 4.4; this.pn.add(fx, 4, fz, .8, 2.4, 0, 2.8, 1, 4.4, PC.dark, .5); this.pa.add(fx, 3.4, fz, 0, 1.8, 0, .6, 1.7, .3, PC.fire, .8); }
      p.tur.forEach((t, k) => { const q = b.slots[k]; if (!t) return; const id = i * 4 + k, h = this.th[id] || (this.th[id] = { h: Math.atan2(q.x - b.x, q.z - b.z), at: 0 }); h.at = Math.max(0, h.at - dt * 2.6); const L = this.where(t.tgt); if (L) h.h += angD(h.h, Math.atan2(L.x - q.x, L.z - q.z)) * (1 - Math.exp(-9 * dt)); const s = 1.05 + t.lvl * .055, y = this.world.vh(q.x, q.z) - .08; dm.position.set(q.x, y, q.z); dm.rotation.set(0, ry, 0); dm.scale.setScalar(s); dm.updateMatrix(); this.bld('p', p.age, lod).put(dm.matrix, c); const rec = h.at * h.at * .32; dm.position.set(q.x - Math.sin(h.h) * rec, y + PY[this.age0(p.age)] * s, q.z - Math.cos(h.h) * rec); dm.rotation.set(0, h.h, 0); dm.scale.setScalar(s * 1.18); dm.updateMatrix(); this.bld('h' + t.type, p.age, lod).put(dm.matrix, c); if (t.hpF < .985) this.bar(q.x, 7, q.z, t.hpF, c, 2.6); });
    });
    // itinéraire du dernier ordre : pastilles qui défilent le long du chemin réel
    const R = this.trailP; if (R) { R.t += dt; const a = Math.min(1, (R.d - R.t) * 1.2); if (a <= 0) this.trailP = null; else { let acc = -(M.shared.uTime.value * 5 % 3.4), n = 0; for (let i = 1; i < R.p.length && n < 140; i++) { const p = R.p[i - 1], q = R.p[i], l = hyp(q.x - p.x, q.z - p.z); if (l < .01) continue; while (acc + 3.4 <= l) { acc += 3.4; const k = acc / l; if (k >= 0) { this.ring(p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k, .42, R.c, a * .9, 3); n++; } } acc -= l; } } }
  }
  // feux, fumées, pétales et étincelles des bases (la maquette est vue en miroir, d'où -x)
  alive(b, p, ry, g, dt) {
    const c = Math.cos(ry) * KS, s = Math.sin(ry) * KS, R = Math.random;
    for (const [k, X, Y, Z, n] of LIFE[p.age]) { if (R() > n * dt) continue; const x = b.x - X * c + Z * s, y = g + Y * KS, z = b.z + X * s + Z * c, j = () => (R() - .5);
      if (k === 'f') { this.pa.add(x + j() * .3, y, z + j() * .3, j() * .4, 1.8, j() * .4, .8, .55, .1, PC.fire, .6); if (R() < .5) this.pn.add(x, y + .7, z, .5, 1.5, .1, 2.6, .5, 1.9, PC.smoke, .22); }
      else if (k === 'd') this.pn.add(x + j() * .3, y, z + j() * .3, .9 + j() * .3, 2.3, .25, 4.2, .9, 4.4, PC.dark, .5);
      else if (k === 's') this.pn.add(x, y, z, .4, 1.1, .1, 3, .3, 1.5, PC.white, .2);
      else if (k === 'p') this.pn.add(x + j() * 3, y + R(), z + j() * 3, .7 + j(), -.55, .3 + j(), 3.4, .16, .14, PC.petal, .9);
      else if (k === 'b') this.pa.add(x + j() * 1.4, y - 2 - R() * 2, z + j() * 1.4, 0, 2.4, 0, 1.3, .35, .05, PC.blue, .7);
      else { const a = R() * 6.28, q = 2.6 + R(); this.pa.add(x + Math.cos(a) * q, y + j() * .8, z + Math.sin(a) * q, -Math.cos(a) * q * 1.6, .2, -Math.sin(a) * q * 1.6, 1.1, .4, .08, PC.purple, .7); } }
  }
  route(p, c) { this.trailP = { p, c: lin(c), t: 0, d: 4.5 }; }
  zone(S, dt, time) {
    const M = this.world.map.mines;
    while (this.lights.length < M.length) { const b = new T.Mesh(this.beam.geometry, this.beam.material.clone()); b.material.uniforms.uTime = this.beam.material.uniforms.uTime; b.material.uniforms.uNoise = this.beam.material.uniforms.uNoise; b.material.uniforms.uA.value = 0; b.renderOrder = 11; this.scene.add(b); this.lights.push(b); }
    this.lights.forEach((b, k) => {
      const z = S.mines[k], m = M[k]; b.visible = !!z; if (!z) return; const o = z.owner, c = o >= 0 ? this.col(o) : z.cap >= 0 && z.prog > 0 ? this.col(z.cap) : PC.gold, u = b.material.uniforms, big = k ? .62 : 1; b.position.set(m.x, 1, m.z); b.scale.set(big, big, big);
      u.uC.value.lerp(c, 1 - Math.exp(-4 * dt)); u.uA.value = damp(u.uA.value, o >= 0 ? .5 : .2, 3, dt); if (!this.menu) { this.ring(m.x, m.z, m.r, u.uC.value, z.contested ? .55 + .45 * Math.sin(time * 9) : .9, 2); if (z.prog > 0 && z.prog < 100) this.ring(m.x, m.z, m.r * z.prog / 100, u.uC.value, .45, 1); }
      if (Math.random() < dt * (o >= 0 ? 9 : 3) * big) { const a = Math.random() * 6.28, r = Math.random() * 3 * big; this.pa.add(m.x + Math.cos(a) * r, 1.5, m.z + Math.sin(a) * r, 0, 2 + Math.random() * 2, 0, 1.6, .28, .05, PC.gold, 1); }
    });
  }
  projectiles(dt) {
    let n = 0; const F = this.fly;
    for (let i = 0; i < F.length; i++) {
      const f = F[i]; f.t += dt; if (f.t < 0) { F[n++] = f; continue; } if (f.id && f.id < G.BT) { const L = this.where(f.id); if (L) f.b = L; else { const q = f.t / f.d < .75 && f.k !== 'heal' ? this.nextTo(f.b, f.o) : null; if (q) { f.id = q.id; f.k0 = f.t / f.d; f.ox = f.b.x - q.x; f.oz = f.b.z - q.z; f.b = this.where(q.id); } else f.id = 0; } if (f.k0 !== undefined && f.id) { const m = Math.max(0, (1 - f.t / f.d) / (1 - f.k0)); f.b.x += f.ox * m; f.b.z += f.oz * m; } } const k = f.t / f.d, a = f.a, b = f.b, by = b.y === undefined ? 0 : b.y;
      if (k >= 1) { if (f.k !== 'heal') { if (f.big) { this.boom(b.x, by + .2, b.z, f.big, f.k === 'void' || f.k === 'quant' ? 2 : f.k === 'plasma' || f.k === 'laser' ? 1 : 0); if (f.sky) this.kick(f.big > 1 ? .55 : .2, b); } else for (let j = 0; j < 2; j++) this.pa.add(b.x, by, b.z, (Math.random() - .5) * 4, 1.5, (Math.random() - .5) * 4, .22, .3, .05, f.k === 'laser' ? PC.blue : f.k === 'frost' || f.k === 'quant' ? PC.purple : PC.spark, .9, 6); } continue; }
      F[n++] = f; const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = a.y + (by - a.y) * k + (f.arc || 0) * 4 * k * (1 - k);
      if (f.k === 'heal') { this.pa.add(x, y, z, 0, .3, 0, .35, .45, .1, PC.heal, .8); continue; }
      const dy = (by - a.y) + (f.arc || 0) * 4 * (1 - 2 * k), dxz = hyp(b.x - a.x, b.z - a.z); dm.position.set(x, y, z); dm.rotation.set(-Math.atan2(dy, dxz), Math.atan2(b.x - a.x, b.z - a.z), 0, 'YXZ'); if (f.k === 'rock' || f.k === 'meteor' || f.k === 'jar' || f.k === 'mud') dm.rotation.x += f.t * 7; dm.scale.setScalar(f.sc || 1); dm.updateMatrix(); dm.rotation.order = 'XYZ'; this.shots[f.k].put(dm.matrix, PC.team);
      if (f.trail === 2) { this.pa.add(x, y, z, 0, .4, 0, .4, 1.9, .3, PC.fire, .8); if (Math.random() < .6) this.pn.add(x, y, z, 0, .6, 0, 1.2, .9, 2.6, PC.dark, .4); } else if (f.trail === 3) this.pa.add(x, y, z, 0, 0, 0, .22, .6, .1, PC.fire, .8); else if (f.trail && Math.random() < dt * 45) this.pn.add(x, y, z, 0, .4, 0, .7, .3, 1, f.k === 'plasma' ? PC.splash : PC.smoke, .4);
    }
    F.length = n;
    this.planes = this.planes.filter(p => { p.t += dt; const x = p.x + p.t * 48; dm.position.set(x, 26, p.z); dm.rotation.set(0, 1.5708, 0); dm.scale.setScalar(1.25); dm.updateMatrix(); this.plane.put(dm.matrix, this.col(p.o)); return p.t < 4; });
    this.fx = this.fx.filter(f => { const s = f.s || 1; dm.position.set(f.x, f.y, f.z); dm.rotation.set(0, f.h, 0); dm.scale.setScalar(s); dm.updateMatrix(); this.shots[f.k].put(dm.matrix, PC.white); f.t += dt; return f.t < f.d; });
    this.obm.visible = false; this.beams = this.beams.filter(b => { b.t += dt; const k = b.t / b.d, a = Math.min(1, b.t * 3) * Math.min(1, (1 - k) * 4); this.ring(b.x, b.z, G.SP_R, this.col(b.o), a, 2); this.aura(b, dt); if (b.age === 8 && b.t > .4) { const wob = Math.sin(b.t * 2.6) * 3.4, x = b.x + wob, z = b.z + Math.cos(b.t * 3.3) * 3.4; this.obm.visible = true; this.obm.position.set(x, 0, z); const s = 1.7 * a * (1 + Math.sin(b.t * 40) * .08); this.obm.scale.set(s, 1, s); this.obm.material.uniforms.uA.value = a; this.obm.material.uniforms.uC.value.copy(PC.blue); if (Math.random() < dt * 28) { this.boom(x + (Math.random() - .5) * 3, .6, z + (Math.random() - .5) * 3, 1, true); this.kick(.6, b); } } return k < 1; });
  }
  /* vignettes de l'interface, rendues avec les vrais modèles */
  portrait(kind, t, age, ci, size = 192) {
    age = this.age0(age); const key = [kind, t, age, ci].join(); if (this.cache[key]) return this.cache[key];
    if (!this.ps) { this.ps = new T.Scene(); this.ps.environment = this.scene.environment; const l = new T.DirectionalLight(0xfff0d8, 3); l.position.set(-3, 5, 4); this.ps.add(l, new T.HemisphereLight(0xbfd8ff, 0x5a5030, .7)); this.pc = new T.PerspectiveCamera(24, 1, .1, 90); this.pp = new Post(this.r); this.pb = Fig.boneTex(1); this.pm = Fig.material(this.pb); }
    const P = Fig.load.ready[age], c = LC[ci], ic = new T.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b, 0]), 4), ms = [], bx = new T.Box3(); let zoom = .43;
    if (kind === 'u') { const g = share(P['u' + t][0]), rig = FigRig[age][t]; g.setAttribute('iC', ic); g.setAttribute('iR', new T.InstancedBufferAttribute(new Float32Array(1), 1)); g.instanceCount = 1; Rig.pose(rig, Rig.world(WM, 0, 0, 0, 0, 1), { t: 1.2, a: 0, m: rig.pose === 'melee' || rig.pose === 'aim2' ? .6 : 0, mv: 0, ph: .6, amp: .3, id: 0, aim: 0, roll: 0 }, this.pb.image.data, 0); this.pb.needsUpdate = true; const m = new T.Mesh(g, this.pm); m.frustumCulled = false; ms.push(m); if (rig.k === 'human') { bx.min.set(-.42, .62, -.3); bx.max.set(.42, 1.98, .4); zoom = .5; } else if (rig.k === 'mount') { bx.min.set(-.6, .2, -1); bx.max.set(.6, rig.beast === 'horse' ? 2.9 : 4.2, 1.6); } else bx.copy(P['u' + t][0].boundingBox); }
    else { const add = (g0, y) => { const g = new T.BufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setAttribute('iC', ic); const m = new T.InstancedMesh(g, this.still, 1); m.setMatrixAt(0, new T.Matrix4().makeTranslation(0, y, 0)); m.frustumCulled = false; ms.push(m); bx.union(g0.boundingBox.clone().translate(new T.Vector3(0, y, 0))); }; if (kind === 'k') add(P.k[0], 0); else { add(P.p[0], 0); add(P['h' + t][0], PY[age]); bx.min.y = PY[age] - 1.1; zoom = .5; } }
    ms.forEach(m => this.ps.add(m)); const o = bx.getCenter(new T.Vector3()), d = bx.getSize(new T.Vector3()).length() * zoom / Math.sin(.2094); this.pc.position.set(o.x + d * .5, o.y + d * .26, o.z + d * .83); this.pc.lookAt(o);
    const r = this.r, pr = r.getPixelRatio(), cv = document.createElement('canvas'), cl = M.shared.uCloud.value; cv.width = cv.height = size; this.pp.size(size, size); r.setClearColor(0, 0); M.shared.uCloud.value = 0; r.setViewport(0, 0, size / pr, size / pr); this.pp.render(this.ps, this.pc, 0); M.shared.uCloud.value = cl; r.setViewport(0, 0, innerWidth, innerHeight); cv.getContext('2d').drawImage(r.domElement, 0, r.domElement.height - size, size, size, 0, 0, size, size); ms.forEach(m => { this.ps.remove(m); if (m.isInstancedMesh) m.dispose(); });
    return this.cache[key] = cv.toDataURL();
  }
}
window.View = View; window.TEAM = { COLORS, CNAMES };
})();
